import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Ban, Check, CheckCircle2, Loader2, RotateCcw, Upload } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { usePermissoes } from '@/contexts/PermissoesContext';
import { useAjusteExecucao } from '@/contexts/AjusteExecucaoContext';
import { contasApi } from '@/services/contasBancarias.service';
import type { ContaBancaria } from '@/types/contaBancaria';
import { conciliacaoApi } from '@/services/conciliacao.service';
import { extrairMensagemErro } from '@/services/http';
import { dataBr, formatarMoeda } from '@/lib/masks';
import type {
  ContaDoExtrato,
  LancamentoPendente,
  LinhaExtrato,
  ResultadoImportacaoOfx,
} from '@/types/conciliacao';
import { BANCO } from '@/lib/dominiosFaseV';

type Filtro = 'pendentes' | 'conciliados' | 'ignorados' | 'todos';

/**
 * "Banco do Brasil ag. 1478 c/ 123655-9" — como a conta do extrato se anuncia.
 *
 * Com mais de uma, lista todas: o usuário pode ter importado dois arquivos, e
 * saber qual deles é de outra parceria é metade da resposta.
 */
const rotuloContas = (contas: ContaDoExtrato[]): string =>
  contas
    .map((c) => {
      const banco = BANCO.find((b) => b.value === String(c.banco))?.label ?? `banco ${c.banco ?? '—'}`;
      const agencia = c.agencia ? ` ag. ${c.agencia}` : '';
      return `${banco}${agencia} c/ ${c.conta ?? '—'} (${c.linhas} linha${c.linhas === 1 ? '' : 's'})`;
    })
    .join(' · ');

const FILTROS: { key: Filtro; label: string }[] = [
  { key: 'pendentes', label: 'A conciliar' },
  { key: 'conciliados', label: 'Conciliados' },
  { key: 'ignorados', label: 'Ignorados' },
  { key: 'todos', label: 'Todos' },
];

/**
 * Conciliação bancária.
 *
 * É a única tela do sistema que compara o que foi **lançado** com o que de fato
 * **aconteceu na conta**. Todo o resto — plano, cronograma, prestação — confia
 * no que alguém digitou; aqui o banco é a testemunha.
 *
 * Por isso ela revela duas coisas que nenhuma outra revela: o que saiu da conta
 * e ninguém lançou, e o que foi lançado duas vezes.
 *
 * A lista abre em **"A conciliar"** de propósito: o que já foi conferido não
 * pede atenção, e uma tela que mostra tudo misturado ensina a ignorá-la.
 */
/** "341 — Itaú Unibanco" a partir do código da tabela oficial. */
const rotuloBanco = (codigo: number) =>
  BANCO.find((b) => b.value === String(codigo))?.label ?? String(codigo);

export function Conciliacao() {
  const { pode } = usePermissoes();
  const podeEditar = pode('EXECUCAO_CONCILIACAO', 'EDICAO');

  const [linhas, setLinhas] = useState<LinhaExtrato[]>([]);
  const [filtro, setFiltro] = useState<Filtro>('pendentes');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoImportacaoOfx | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [lancamentos, setLancamentos] = useState<LancamentoPendente[]>([]);

  /*
   * A janela dos lançamentos pendentes: o **exercício corrente**.
   *
   * O filtro da tela nasce vazio, e para o extrato isso significa "tudo" —
   * comportamento que não muda, porque linha antiga ainda pendente precisa
   * aparecer. Mas "tudo" não serve aqui: varrer os pagamentos do órgão desde
   * sempre responde mais do que se quer ler.
   *
   * **A primeira versão usava os últimos 90 dias, e era a unidade errada.** Em
   * setembro, uma janela de 90 dias começa em julho — e escondia por completo
   * os pagamentos de maio e junho, que é exatamente o que a conciliação tem a
   * fazer. A tela abria vazia parecendo que não havia nada a conciliar.
   *
   * O exercício é a unidade certa porque é a do resto do sistema: a prestação
   * é anual, o plano é por exercício, e a conciliação existe para fechar o ano.
   * Um ano de lançamentos de um órgão é consulta pequena — o índice
   * `[clienteId, dataPagamento]` serve exatamente a ela.
   */
  const janelaPendentes = useMemo(() => {
    const exercicio = new Date().getFullYear();
    if (de && ate) return { de, ate, padrao: false, exercicio };
    return {
      de: de || `${exercicio}-01-01`,
      ate: ate || `${exercicio}-12-31`,
      padrao: true,
      exercicio,
    };
  }, [de, ate]);
  // A conciliação acontece dentro de um ajuste: só as contas dele, e só os
  // lançamentos dele. O portão garante que ele existe.
  const { ajusteId } = useAjusteExecucao();

  /*
   * E **uma conta de cada vez**, quando o usuário escolhe uma.
   *
   * A parceria costuma ter uma conta por fonte de recurso, e o extrato é
   * sempre de uma só: sem escolher, o movimento das três contas do convênio
   * era confrontado com o extrato de uma delas, e o que não casava parecia
   * pendência. "Todas" continua sendo o padrão, porque é o que responde
   * "sobrou alguma coisa em qualquer conta?".
   */
  const [contaBancariaId, setContaBancariaId] = useState('');
  const [contas, setContas] = useState<ContaBancaria[]>([]);

  useEffect(() => {
    let vivo = true;
    contasApi
      .listar(true, ajusteId ?? undefined)
      .then((r) => vivo && setContas(r))
      .catch(() => vivo && setContas([]));
    // Trocar de parceria invalida a escolha: a conta da anterior não existe
    // aqui, e manter o id filtraria por algo que a lista não mostra.
    setContaBancariaId('');
    return () => {
      vivo = false;
    };
  }, [ajusteId]);
  const [enviando, setEnviando] = useState(false);
  const [agindo, setAgindo] = useState<string | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);

  /*
   * Data pela metade não vai ao servidor.
   *
   * O `<input type="date">` entrega o ano com **mais de quatro dígitos** quando
   * se digita um a mais (`20267-06-01`), e o servidor respondia 500 — "Erro
   * interno do servidor" numa tela em que o usuário só estava escolhendo o
   * período. O servidor passou a recusar com mensagem; aqui nem se pergunta.
   */
  const periodo = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

  useEffect(() => {
    let vivo = true;
    setCarregando(true);
    conciliacaoApi
      .listar({
        de: periodo(de),
        ate: periodo(ate),
        ajusteId: ajusteId ?? undefined,
        contaBancariaId: contaBancariaId || undefined,
      })
      .then((r) => vivo && setLinhas(r))
      .catch((e) => vivo && setErro(extrairMensagemErro(e, 'Falha ao carregar o extrato.')))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [refreshKey, de, ate, ajusteId, contaBancariaId]);

  /*
   * De quais contas é o extrato — carregado **só quando a lista está vazia**.
   *
   * É o que separa "nenhum extrato importado" de "o extrato é de outra conta".
   * Dentro de um ajuste as linhas são recortadas pelas contas dele, e um
   * extrato de outra conta some por inteiro: sem esta resposta a tela mandava
   * importar de novo um arquivo que já tinha entrado.
   */
  const [contasExtrato, setContasExtrato] = useState<ContaDoExtrato[]>([]);
  const listaVazia = !carregando && linhas.length === 0;

  useEffect(() => {
    if (!listaVazia) return;
    let vivo = true;
    conciliacaoApi
      .contasDoExtrato({ de: periodo(de), ate: periodo(ate) })
      .then((r) => vivo && setContasExtrato(r))
      .catch(() => vivo && setContasExtrato([]));
    return () => {
      vivo = false;
    };
  }, [listaVazia, de, ate, refreshKey]);

  /*
   * O outro lado: o que o sistema lançou e o banco ainda não confirmou.
   *
   * Consulta separada, e não um recorte das linhas do extrato, porque a
   * pergunta é a inversa — e vale **antes** de existir extrato. Sem ela, a aba
   * "A conciliar" abria vazia dizendo "nenhum extrato importado", como se não
   * houvesse nada a conciliar quando havia dez pagamentos esperando.
   *
   * Falha em silêncio: o extrato é o conteúdo principal da tela, e um erro
   * nesta consulta não pode esconder aquele.
   */
  useEffect(() => {
    let vivo = true;
    conciliacaoApi
      .pendentes({
        ...janelaPendentes,
        ajusteId: ajusteId ?? undefined,
        contaBancariaId: contaBancariaId || undefined,
      })
      .then((r) => vivo && setLancamentos(r))
      .catch(() => vivo && setLancamentos([]));
    return () => {
      vivo = false;
    };
  }, [refreshKey, janelaPendentes.de, janelaPendentes.ate, ajusteId, contaBancariaId]);

  const recarregar = () => setRefreshKey((k) => k + 1);

  async function importar(file: File) {
    setErro(null);
    setResultado(null);
    setEnviando(true);
    try {
      setResultado(await conciliacaoApi.importar(file));
      recarregar();
    } catch (e) {
      setErro(extrairMensagemErro(e, 'Não foi possível importar o extrato.'));
    } finally {
      setEnviando(false);
      if (arquivo.current) arquivo.current.value = '';
    }
  }

  async function agir(id: string, dados: Parameters<typeof conciliacaoApi.conciliar>[1]) {
    setErro(null);
    setAgindo(id);
    try {
      await conciliacaoApi.conciliar(id, dados);
      recarregar();
    } catch (e) {
      setErro(extrairMensagemErro(e, 'Não foi possível atualizar a conciliação.'));
    } finally {
      setAgindo(null);
    }
  }

  const visiveis = linhas.filter((l) => {
    if (filtro === 'todos') return true;
    if (filtro === 'ignorados') return l.ignorado;
    if (filtro === 'conciliados') return !!l.conciliadoEm && !l.ignorado;
    return !l.conciliadoEm && !l.ignorado;
  });

  const pendentes = linhas.filter((l) => !l.conciliadoEm && !l.ignorado);
  const saldoPendente = pendentes.reduce((s, l) => s + l.valor, 0);

  return (
    <>
      <PageHeader
        title="Conciliação Bancária"
        subtitle="O extrato do banco confrontado com o que foi lançado. Importe o OFX e confirme os pares."
        actions={
          podeEditar && (
            <>
              <input
                ref={arquivo}
                type="file"
                accept=".ofx,.qfx"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])}
              />
              <Button variant="success" onClick={() => arquivo.current?.click()} disabled={enviando}>
                {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                {enviando ? 'Importando...' : 'Importar OFX'}
              </Button>
            </>
          )
        }
      />

      {erro && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      {/* O resultado diz quantas já existiam: reimportar um período que se
          sobrepõe é o caso comum, e sem esse número o usuário acha que o
          arquivo não entrou. */}
      {resultado && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          <p>
            <strong>{resultado.novas}</strong> transação(ões) importada(s) de {resultado.lidas} lidas
            {resultado.repetidas > 0 && ` · ${resultado.repetidas} já existiam (não duplicadas)`}
            {resultado.periodo.inicial && ` · período ${dataBr(resultado.periodo.inicial)} a ${dataBr(resultado.periodo.final ?? resultado.periodo.inicial)}`}
          </p>
          {resultado.erros.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-xs">
              {resultado.erros.slice(0, 5).map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-ink-200 p-1 dark:border-ink-700">
          {FILTROS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFiltro(f.key)}
              className={`focus-ring rounded-lg px-3 py-1.5 text-sm transition-colors ${
                filtro === f.key
                  ? 'bg-brand-500 font-medium text-white'
                  : 'text-ink-600 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800'
              }`}
            >
              {f.label}
              {f.key === 'pendentes' && pendentes.length > 0 && ` (${pendentes.length})`}
            </button>
          ))}
        </div>
        {/* A conta vem antes das datas: ela é o recorte principal desta tela,
            e o período só afina o que já foi recortado. */}
        {contas.length > 0 && (
          <div className="w-64">
            <Select
              label="Conta bancária"
              name="contaBancariaId"
              value={contaBancariaId}
              onChange={(ev) => setContaBancariaId(ev.target.value)}
              options={[
                { value: '', label: 'Todas as contas do ajuste' },
                ...contas.map((c) => ({
                  value: c.id,
                  label: c.apelido || `${c.conta} — ${rotuloBanco(c.banco)}`,
                })),
              ]}
            />
          </div>
        )}
        <div className="w-40">
          <Input label="De" name="de" type="date" value={de} onChange={(e) => setDe(e.target.value)} />
        </div>
        <div className="w-40">
          <Input label="Até" name="ate" type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
        </div>
      </div>

      {pendentes.length > 0 && (
        <p className="mb-3 text-sm text-ink-500 dark:text-ink-400">
          {pendentes.length} linha(s) a conciliar · saldo{' '}
          <strong className="text-ink-800 dark:text-ink-100">{formatarMoeda(saldoPendente)}</strong>
        </p>
      )}

      {carregando ? (
        <div className="py-12 text-center">
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-brand-500" />
        </div>
      ) : visiveis.length === 0 ? (
        <div className="rounded-xl border border-ink-200 px-4 py-10 text-center text-sm text-ink-400 dark:border-ink-700">
          {linhas.length === 0 ? (
            contasExtrato.length > 0 ? (
              /*
               * Há extrato — só não é deste ajuste.
               *
               * Dizer "importe o OFX" aqui mandaria repetir uma importação que
               * já deu certo, e o usuário repetiria quantas vezes fossem
               * necessárias sem nunca ver uma linha. O que falta é o vínculo
               * entre a conta do extrato e a parceria, e é ele que a frase
               * aponta — nomeando a conta que de fato foi importada.
               */
              <>
                <p className="text-ink-600 dark:text-ink-300">
                  O extrato importado é de outra conta: {rotuloContas(contasExtrato)}.
                </p>
                <p className="mt-1">
                  Esta parceria só mostra o extrato das contas que ela declara, em{' '}
                  <strong>Ajuste → Fontes de Recursos e Contas</strong>. Declare a conta acima ali,
                  ou importe o OFX da conta certa.
                </p>
              </>
            ) : lancamentos.length > 0 ? (
              // Com lançamentos esperando, "nada a conciliar" seria falso: há
              // o que conferir, falta o lado do banco.
              'Extrato ainda não importado — os lançamentos abaixo estão esperando o confronto. Baixe o OFX no internet banking e use o botão acima.'
            ) : (
              'Nenhum extrato importado. Baixe o OFX no internet banking e use o botão acima.'
            )
          ) : filtro === 'pendentes' ? (
            'Nada a conciliar no período. Tudo conferido.'
          ) : (
            'Nenhuma linha neste filtro.'
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-ink-200 dark:border-ink-700">
          {/*
            `table-fixed`: as larguras são do cabeçalho, não do conteúdo. Sem
            isso o histórico do banco ("TRANSFERÊNCIA RECEBIDA - 26/02 16:56
            PREFEITURA…") esticava a coluna e empurrava "Ações" para fora da
            tela — os botões Conciliar e Ignorar existiam e ninguém os achava.
            O texto longo é cortado com reticências e aparece inteiro no title.
          */}
          <table className="w-full min-w-[980px] table-fixed text-sm">
            <thead className="bg-ink-50/70 text-left text-[11px] uppercase tracking-wide text-ink-400 dark:bg-ink-800/40">
              <tr>
                <th className="w-28 px-3 py-2 font-medium">Data</th>
                <th className="px-3 py-2 font-medium">Histórico do banco</th>
                <th className="w-36 px-3 py-2 text-right font-medium">Valor</th>
                <th className="w-[28%] px-3 py-2 font-medium">Lançamento no sistema</th>
                <th className="w-52 px-3 py-2 text-center font-medium">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100 dark:divide-ink-800">
              {visiveis.map((l) => (
                <tr key={l.id} className="hover:bg-ink-50/50 dark:hover:bg-ink-800/20">
                  <td className="px-3 py-2 tabular-nums text-ink-600 dark:text-ink-300">{dataBr(l.data)}</td>
                  <td className="px-3 py-2">
                    <span className="block truncate text-ink-800 dark:text-ink-100" title={l.descricao}>
                      {l.descricao}
                    </span>
                    {l.observacao && (
                      <span className="block truncate text-xs text-ink-400">{l.observacao}</span>
                    )}
                  </td>
                  <td
                    className={`px-3 py-2 text-right tabular-nums ${
                      l.valor < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatarMoeda(l.valor)}
                  </td>
                  <td className="px-3 py-2">
                    {l.ignorado ? (
                      <Badge tone="neutral">Ignorado</Badge>
                    ) : l.conciliadoEm ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span className="text-xs">Conciliado</span>
                      </span>
                    ) : l.sugestao ? (
                      <span className="block truncate text-ink-600 dark:text-ink-300" title={l.sugestao.descricao}>
                        {l.sugestao.descricao}
                        <span className="ml-1 text-xs text-ink-400">
                          {formatarMoeda(l.sugestao.valor)} · {dataBr(l.sugestao.data)}
                        </span>
                      </span>
                    ) : (
                      /* Sem sugestão é informação, não falha: ou não há
                         lançamento correspondente — e aí falta lançar —, ou há
                         mais de um candidato idêntico e o sistema se cala de
                         propósito. */
                      <span className="text-xs text-amber-600 dark:text-amber-400">
                        Sem correspondência automática
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {podeEditar && (
                      <div className="flex items-center justify-center gap-1">
                        {agindo === l.id ? (
                          <Loader2 className="h-4 w-4 animate-spin text-brand-500" />
                        ) : l.conciliadoEm || l.ignorado ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => agir(l.id, { pagamentoId: null, receitaId: null, ignorado: false })}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Desfazer
                          </Button>
                        ) : (
                          <>
                            {l.sugestao && (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() =>
                                  agir(
                                    l.id,
                                    l.sugestao!.tipo === 'PAGAMENTO'
                                      ? { pagamentoId: l.sugestao!.id }
                                      : { receitaId: l.sugestao!.id },
                                  )
                                }
                              >
                                <Check className="h-3.5 w-3.5" />
                                Conciliar
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => agir(l.id, { ignorado: true })}
                              title="Tarifa, rendimento, transferência entre contas próprias"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              Ignorar
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/*
        O outro lado da conciliação, só na aba "A conciliar".

        Nas outras o recorte é sobre linhas do extrato ("conciliados",
        "ignorados"), e uma lista de lançamentos ali não responderia ao filtro
        escolhido — apareceria como ruído fixo no rodapé de toda aba.
      */}
      {/*
        A seção aparece **mesmo vazia**, e isso é correção de um erro meu.

        Escondê-la quando não há lançamentos fazia a tela ficar idêntica à de
        antes desta funcionalidade existir — e foi o que aconteceu quando a
        janela padrão (90 dias) não alcançava os lançamentos de maio: o usuário
        via "nenhum extrato importado" e concluía, com razão, que nada tinha
        sido feito. Dizer "procurei no exercício X e não achei" custa três
        linhas e é verificável; o silêncio não é.
      */}
      {filtro === 'pendentes' && (
        <div className="mt-6">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink-800 dark:text-ink-100">
              Lançados no sistema, ainda sem correspondência no extrato
              <span className="ml-2 font-normal text-ink-400">
                {janelaPendentes.padrao
                  ? `· exercício ${janelaPendentes.exercicio}`
                  : `· ${dataBr(janelaPendentes.de)} a ${dataBr(janelaPendentes.ate)}`}
              </span>
            </h3>
            <span className="text-sm text-ink-500 dark:text-ink-400">
              {lancamentos.length} lançamento(s) · saldo{' '}
              <strong className="text-ink-800 dark:text-ink-100">
                {formatarMoeda(lancamentos.reduce((s, l) => s + Math.abs(l.valor), 0))}
              </strong>
            </span>
          </div>

          {lancamentos.length === 0 ? (
            <div className="rounded-xl border border-ink-200 px-4 py-8 text-center text-sm text-ink-400 dark:border-ink-700">
              Nenhum pagamento ou receita sem correspondência no período. Se o que você procura é de
              outro exercício, ajuste o <strong>De</strong> e o <strong>Até</strong> acima.
            </div>
          ) : (
          <div className="overflow-x-auto rounded-xl border border-ink-200 dark:border-ink-700">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="bg-ink-50/70 text-left text-[11px] uppercase tracking-wide text-ink-400 dark:bg-ink-800/40">
                <tr>
                  <th className="w-28 px-3 py-2 font-medium">Data</th>
                  <th className="w-28 px-3 py-2 font-medium">Tipo</th>
                  <th className="px-3 py-2 font-medium">Lançamento</th>
                  <th className="w-36 px-3 py-2 text-right font-medium">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100 dark:divide-ink-800">
                {lancamentos.map((l) => (
                  <tr key={`${l.tipo}-${l.id}`} className="hover:bg-ink-50/50 dark:hover:bg-ink-800/20">
                    <td className="px-3 py-2 tabular-nums text-ink-600 dark:text-ink-300">
                      {dataBr(l.data)}
                    </td>
                    <td className="px-3 py-2">
                      <Badge tone={l.tipo === 'RECEITA' ? 'success' : 'neutral'}>
                        {l.tipo === 'RECEITA' ? 'Receita' : 'Pagamento'}
                      </Badge>
                    </td>
                    <td className="max-w-0 px-3 py-2">
                      <span
                        className="block truncate text-ink-700 dark:text-ink-200"
                        title={l.descricao}
                      >
                        {l.descricao}
                      </span>
                    </td>
                    <td
                      className={`px-3 py-2 text-right tabular-nums ${
                        l.tipo === 'RECEITA'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-ink-700 dark:text-ink-200'
                      }`}
                    >
                      {formatarMoeda(Math.abs(l.valor))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}

          {/* Não há ação nesta tabela, e é deliberado: conciliar exige os dois
              lados. Marcar aqui seria dizer que o banco confirmou algo que o
              extrato não mostra — exatamente a afirmação que a conciliação
              existe para não deixar ninguém fazer. */}
          {lancamentos.length > 0 && (
            <p className="mt-2 text-xs text-ink-400">
              Estes lançamentos ainda não foram encontrados no extrato. Importe o OFX do período: os
              que casarem aparecem acima com a sugestão de par. O que sobrar aqui depois disso é
              pagamento que não saiu, repasse que não caiu, ou lançamento com valor ou data errados.
            </p>
          )}
        </div>
      )}

      <div className="mt-4 space-y-1 text-xs text-ink-400">
        <p>
          <strong>Reimportar é seguro.</strong> Cada transação tem o identificador do banco, e o
          sistema ignora as que já entraram — inclusive quando o período do novo extrato se sobrepõe
          ao anterior.
        </p>
        <p>
          <strong>Sem correspondência</strong> quer dizer uma de duas coisas: o lançamento não
          existe no sistema — e aí falta lançá-lo —, ou há mais de um candidato idêntico e a
          sugestão se cala. Numa conciliação, errar em silêncio é pior que não sugerir.
        </p>
        <p>
          <strong>Ignorar</strong> é para o que não tem par e não deve ter: tarifa, rendimento de
          aplicação, transferência entre contas próprias. Sem isso elas voltariam a pedir atenção a
          cada importação.
        </p>
      </div>
    </>
  );
}
