import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowLeftRight, Ban, CheckCheck, Link2, Loader2, RotateCcw, Search, Upload, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/lib/cn';
import { usePermissoes } from '@/contexts/PermissoesContext';
import { useAjusteExecucao } from '@/contexts/AjusteExecucaoContext';
import { contasApi } from '@/services/contasBancarias.service';
import type { ContaBancaria } from '@/types/contaBancaria';
import { conciliacaoApi } from '@/services/conciliacao.service';
import { extrairMensagemErro } from '@/services/http';
import { dataBr, formatarMoeda } from '@/lib/masks';
import {
  ROTULO_TIPO_LANCAMENTO,
  sinalDoTipo,
  somaExtrato,
  somaLancamentos,
  type ContaDoExtrato,
  type LancamentoConciliacao,
  type LinhaExtrato,
  type ResultadoImportacaoOfx,
} from '@/types/conciliacao';
import { BANCO } from '@/lib/dominiosFaseV';

/**
 * Conciliação bancária — o sistema de um lado, o extrato do outro.
 *
 * É a única tela que compara o que foi **lançado** com o que de fato
 * **aconteceu na conta**: o banco é a testemunha. As duas colunas lado a lado
 * são o jeito como o contador pensa a conferência, e o painel de soma embaixo é
 * a régua — marque linhas dos dois lados, e o par só se confirma quando a
 * diferença é zero no centavo.
 *
 * **De muitos para muitos.** A TED que paga duas notas, a folha lançada como
 * um pagamento e paga em vários PIX, a transferência que soma três receitas:
 * tudo vira um par (P1, P2…), com o mesmo número e a mesma cor nos dois lados.
 *
 * **Nada se concilia sozinho, e nada se ajusta para fechar.** A sugestão de par
 * é só sugestão — "Conciliar todas as sugeridas" confirma de uma vez as que a
 * pessoa está vendo. E diferença que não fecha não ganha lançamento de ajuste:
 * ela é o que a conciliação existe para mostrar.
 */

type FiltroLado = 'pendentes' | 'conciliados' | 'ignorados' | 'todos';

/** "Banco do Brasil ag. 1478 c/ 123655-9" — para explicar extrato de outra conta. */
const rotuloContas = (contas: ContaDoExtrato[]): string =>
  contas
    .map((c) => {
      const banco = BANCO.find((b) => b.value === String(c.banco))?.label ?? `banco ${c.banco ?? '—'}`;
      const agencia = c.agencia ? ` ag. ${c.agencia}` : '';
      return `${banco}${agencia} c/ ${c.conta ?? '—'} (${c.linhas} linha${c.linhas === 1 ? '' : 's'})`;
    })
    .join(' · ');

const rotuloBanco = (codigo: number) => BANCO.find((b) => b.value === String(codigo))?.label ?? String(codigo);

/**
 * A cor de cada par, pelo número. Classes **por extenso** — o Tailwind só gera
 * o que consegue ler no código; classe montada em tempo de execução passaria no
 * typecheck e não pintaria nada. O número (P7) é o que identifica; a cor é para
 * o olho achar o outro lado.
 */
const CORES_PAR = [
  'border-l-emerald-500 bg-emerald-50 dark:bg-emerald-500/10',
  'border-l-sky-500 bg-sky-50 dark:bg-sky-500/10',
  'border-l-amber-500 bg-amber-50 dark:bg-amber-500/10',
  'border-l-violet-500 bg-violet-50 dark:bg-violet-500/10',
  'border-l-pink-500 bg-pink-50 dark:bg-pink-500/10',
  'border-l-cyan-500 bg-cyan-50 dark:bg-cyan-500/10',
  'border-l-orange-500 bg-orange-50 dark:bg-orange-500/10',
];
const SELO_PAR = [
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200',
  'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200',
  'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200',
  'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200',
  'bg-pink-100 text-pink-800 dark:bg-pink-500/20 dark:text-pink-200',
  'bg-cyan-100 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-200',
  'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-200',
];
const corPar = (n: number) => CORES_PAR[(n - 1) % CORES_PAR.length];
const seloPar = (n: number) => SELO_PAR[(n - 1) % SELO_PAR.length];

const chaveLanc = (l: { tipo: string; id: string }) => `${l.tipo}:${l.id}`;
const reais = (c: number) => formatarMoeda(c / 100);

/** Busca por texto ou valor ("1.688", "1688,07"). */
function casaBusca(q: string, texto: string, valor: number): boolean {
  const t = q.trim().toLowerCase();
  if (!t) return true;
  if (texto.toLowerCase().includes(t)) return true;
  const digitos = t.replace(/[^\d,]/g, '').replace(',', '.');
  return !!digitos && Math.abs(valor).toFixed(2).includes(digitos);
}

export function Conciliacao() {
  const { pode } = usePermissoes();
  const podeEditar = pode('EXECUCAO_CONCILIACAO', 'EDICAO');
  const { ajusteId } = useAjusteExecucao();

  const [linhas, setLinhas] = useState<LinhaExtrato[]>([]);
  const [lancamentos, setLancamentos] = useState<LancamentoConciliacao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoImportacaoOfx | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [contaBancariaId, setContaBancariaId] = useState('');
  const [contas, setContas] = useState<ContaBancaria[]>([]);
  const [contasExtrato, setContasExtrato] = useState<ContaDoExtrato[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);

  const [filtroSis, setFiltroSis] = useState<FiltroLado>('pendentes');
  const [filtroExt, setFiltroExt] = useState<FiltroLado>('pendentes');
  const [buscaSis, setBuscaSis] = useState('');
  const [buscaExt, setBuscaExt] = useState('');
  const [selSis, setSelSis] = useState<Set<string>>(new Set());
  const [selExt, setSelExt] = useState<Set<string>>(new Set());
  /** "Lançar como transferência": aberto, com a outra ponta escolhida. */
  const [transf, setTransf] = useState<{ contrapartidaId: string } | null>(null);

  // Data pela metade não vai ao servidor (o <input type="date"> aceita ano de
  // cinco dígitos enquanto se digita, e o servidor recusaria).
  const periodo = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const filtros = useMemo(
    () => ({
      de: periodo(de),
      ate: periodo(ate),
      ajusteId: ajusteId ?? undefined,
      contaBancariaId: contaBancariaId || undefined,
    }),
    [de, ate, ajusteId, contaBancariaId],
  );

  useEffect(() => {
    let vivo = true;
    contasApi
      .listar(true, ajusteId ?? undefined)
      .then((r) => vivo && setContas(r))
      .catch(() => vivo && setContas([]));
    // Trocar de parceria invalida a escolha: a conta da anterior não existe aqui.
    setContaBancariaId('');
    return () => {
      vivo = false;
    };
  }, [ajusteId]);

  useEffect(() => {
    let vivo = true;
    setCarregando(true);
    Promise.all([conciliacaoApi.listar(filtros), conciliacaoApi.lancamentos(filtros)])
      .then(([ext, sis]) => {
        if (!vivo) return;
        setLinhas(ext);
        setLancamentos(sis);
        // A seleção vale só para o que ainda está na tela e pendente.
        setSelExt((s) => new Set([...s].filter((id) => ext.some((l) => l.id === id && !l.grupo && !l.ignorado))));
        setSelSis((s) => new Set([...s].filter((k) => sis.some((l) => chaveLanc(l) === k && !l.grupo))));
      })
      .catch((e) => vivo && setErro(extrairMensagemErro(e, 'Falha ao carregar a conciliação.')))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [refreshKey, filtros]);

  // De quais contas é o extrato — só quando a lista vem vazia, para separar
  // "nenhum extrato importado" de "o extrato é de outra conta".
  const extratoVazio = !carregando && linhas.length === 0;
  useEffect(() => {
    if (!extratoVazio) return;
    let vivo = true;
    conciliacaoApi
      .contasDoExtrato({ de: filtros.de, ate: filtros.ate })
      .then((r) => vivo && setContasExtrato(r))
      .catch(() => vivo && setContasExtrato([]));
    return () => {
      vivo = false;
    };
  }, [extratoVazio, filtros.de, filtros.ate, refreshKey]);

  const recarregar = () => setRefreshKey((k) => k + 1);

  async function importar(file: File) {
    setErro(null);
    setAviso(null);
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

  /** Executa uma ação que muda o estado e recarrega as duas colunas. */
  async function agir(fn: () => Promise<string | void>) {
    setErro(null);
    setAviso(null);
    setOcupado(true);
    try {
      const msg = await fn();
      if (msg) setAviso(msg);
      recarregar();
    } catch (e) {
      setErro(extrairMensagemErro(e, 'Não foi possível atualizar a conciliação.'));
    } finally {
      setOcupado(false);
    }
  }

  // ---- Derivados ----
  const lancPorChave = useMemo(() => new Map(lancamentos.map((l) => [chaveLanc(l), l])), [lancamentos]);
  const linhasSel = linhas.filter((l) => selExt.has(l.id));
  const lancSel = [...selSis].map((k) => lancPorChave.get(k)).filter((l): l is LancamentoConciliacao => !!l);
  const somaSelSis = somaLancamentos(lancSel);
  const somaSelExt = somaExtrato(linhasSel);
  const diferencaSel = somaSelSis - somaSelExt;
  const temDoisLados = lancSel.length > 0 && linhasSel.length > 0;
  const podeConciliar = podeEditar && temDoisLados && diferencaSel === 0 && !ocupado;

  /** A chave do lançamento sugerido para cada linha do extrato. */
  const sugeridoPara = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of linhas) if (l.sugestao) m.set(l.id, `${l.sugestao.tipo}:${l.sugestao.id}`);
    return m;
  }, [linhas]);
  const sugeridos = new Set(sugeridoPara.values());
  const comSugestao = linhas.filter((l) => l.sugestao && !l.grupo && !l.ignorado);

  const extPend = linhas.filter((l) => !l.grupo && !l.ignorado);
  const sisPend = lancamentos.filter((l) => !l.grupo);
  const pares = new Set([...linhas, ...lancamentos].map((x) => x.grupo?.id).filter(Boolean)).size;
  const totalSis = somaLancamentos(lancamentos);
  const totalExt = somaExtrato(linhas.filter((l) => !l.ignorado));

  const visExt = linhas.filter((l) => {
    const ok =
      filtroExt === 'todos' ||
      (filtroExt === 'ignorados' ? l.ignorado : filtroExt === 'conciliados' ? !!l.grupo : !l.grupo && !l.ignorado);
    return ok && casaBusca(buscaExt, l.descricao, l.valor);
  });
  const visSis = lancamentos.filter((l) => {
    const ok = filtroSis === 'todos' || (filtroSis === 'conciliados' ? !!l.grupo : !l.grupo);
    return ok && casaBusca(buscaSis, l.descricao, l.valor);
  });

  // ---- Seleção ----
  function alternarExt(l: LinhaExtrato) {
    if (l.grupo || l.ignorado || !podeEditar) return;
    const marcar = !selExt.has(l.id);
    setSelExt((s) => {
      const n = new Set(s);
      if (marcar) n.add(l.id);
      else n.delete(l.id);
      return n;
    });
    // Atalho: marcar a linha com sugestão marca junto o lançamento sugerido.
    const sug = sugeridoPara.get(l.id);
    if (marcar && sug && !lancPorChave.get(sug)?.grupo) setSelSis((s) => new Set(s).add(sug));
  }
  function alternarSis(l: LancamentoConciliacao) {
    if (l.grupo || !podeEditar) return;
    const k = chaveLanc(l);
    setSelSis((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  }
  /**
   * "Marcar todos" vale para o que está **visível** — respeita a busca e o
   * filtro — e só para o que se pode marcar. É o que faz "buscar 'RENDE FÁCIL'
   * e marcar todos" funcionar; marcar o que a busca escondeu poria no par
   * linhas que o usuário não está vendo. Não puxa as sugestões do outro lado,
   * como o clique numa linha faz: em lote, isso encheria a outra coluna sem
   * ninguém pedir.
   */
  const marcaveisSis = visSis.filter((l) => !l.grupo).map(chaveLanc);
  const marcaveisExt = visExt.filter((l) => !l.grupo && !l.ignorado).map((l) => l.id);
  function alternarTodos(ids: string[], sel: Set<string>, set: React.Dispatch<React.SetStateAction<Set<string>>>) {
    const todos = ids.every((id) => sel.has(id));
    set((s) => {
      const n = new Set(s);
      for (const id of ids) {
        if (todos) n.delete(id);
        else n.add(id);
      }
      return n;
    });
  }
  const limpar = () => {
    setSelExt(new Set());
    setSelSis(new Set());
  };

  // ---- Ações ----
  const conciliarSelecionados = () =>
    agir(async () => {
      const g = await conciliacaoApi.criarGrupo(
        {
          extratoIds: linhasSel.map((l) => l.id),
          pagamentoIds: lancSel.filter((l) => l.tipo === 'PAGAMENTO').map((l) => l.id),
          receitaIds: lancSel.filter((l) => l.tipo === 'RECEITA').map((l) => l.id),
          transferenciaSaidaIds: lancSel.filter((l) => l.tipo === 'TRANSF_SAIDA').map((l) => l.id),
          transferenciaEntradaIds: lancSel.filter((l) => l.tipo === 'TRANSF_ENTRADA').map((l) => l.id),
        },
        filtros,
      );
      limpar();
      return `Par P${g.numero} conciliado: ${linhasSel.length} linha(s) do extrato × ${lancSel.length} lançamento(s).`;
    });

  const conciliarSugeridas = () =>
    agir(async () => {
      const r = await conciliacaoApi.conciliarSugeridas(comSugestao.map((l) => l.id), filtros);
      limpar();
      return r.recusadas.length
        ? `${r.conciliadas} par(es) conciliado(s). ${r.recusadas.length} ficaram para conferir à mão: ${r.recusadas.slice(0, 3).join(' · ')}`
        : `${r.conciliadas} par(es) sugerido(s) conciliado(s).`;
    });

  const desfazer = (grupo: { id: string; numero: number }) =>
    agir(async () => {
      await conciliacaoApi.desfazerGrupo(grupo.id);
      return `Par P${grupo.numero} desfeito: as linhas voltaram para "a conciliar".`;
    });

  const ignorar = (l: LinhaExtrato, ignorado: boolean) =>
    agir(async () => {
      await conciliacaoApi.conciliar(l.id, { ignorado });
      setSelExt((s) => {
        const n = new Set(s);
        n.delete(l.id);
        return n;
      });
    });

  /*
   * "Lançar como transferência" — o caminho do BB Rende Fácil.
   *
   * A conta do extrato é a do filtro, quando escolhida; sem filtro, o servidor
   * a deduz dos dígitos (e, entre corrente e aplicação de mesmo número, fica
   * com a corrente — é o OFX que se baixa). A contrapartida é a outra ponta,
   * e a sugestão é a aplicação da mesma conta.
   */
  const pareceTransf = extPend.filter((l) => l.pareceTransferencia && !l.sugestao);
  const contaDoFiltro = contas.find((c) => c.id === contaBancariaId) ?? null;
  const digitos = (v: string | null | undefined) => (v ?? '').replace(/\D/g, '').replace(/^0+/, '');
  const contaDoExtrato =
    contaDoFiltro ??
    (linhasSel.length
      ? (contas.find((c) => (c.contaTipo ?? 1) === 1 && c.banco === linhasSel[0].banco && digitos(c.conta) === digitos(linhasSel[0].conta)) ??
        null)
      : null);
  const contrapartidas = contas.filter((c) => c.id !== contaDoExtrato?.id);
  const debitosSel = linhasSel.filter((l) => l.valor < 0);
  const creditosSel = linhasSel.filter((l) => l.valor >= 0);

  function abrirTransferencia() {
    // A aplicação de mesmo número é a contrapartida do caso comum.
    const sugerida =
      contrapartidas.find(
        (c) => c.contaTipo === 2 && contaDoExtrato && digitos(c.conta) === digitos(contaDoExtrato.conta),
      ) ??
      contrapartidas.find((c) => c.contaTipo === 2) ??
      contrapartidas[0];
    setTransf({ contrapartidaId: sugerida?.id ?? '' });
  }

  const lancarTransferencias = () =>
    agir(async () => {
      if (!transf?.contrapartidaId) throw new Error('Escolha a outra conta da transferência.');
      const r = await conciliacaoApi.lancarTransferencias(
        {
          extratoIds: linhasSel.map((l) => l.id),
          contrapartidaContaId: transf.contrapartidaId,
          contaExtratoId: contaDoFiltro?.id,
        },
        filtros,
      );
      setTransf(null);
      limpar();
      return `${r.lancadas} transferência(s) lançada(s) e conciliada(s)${r.numeros.length ? ` (P${r.numeros[0]}${r.numeros.length > 1 ? ` a P${r.numeros[r.numeros.length - 1]}` : ''})` : ''}. Elas aparecem em Execução → Financeiro → Transferências entre Contas.`;
    });

  const selecionarTransferencias = () => {
    setSelSis(new Set());
    setSelExt(new Set(pareceTransf.map((l) => l.id)));
  };

  const ignorarSelecionadas = () =>
    agir(async () => {
      for (const l of linhasSel) await conciliacaoApi.conciliar(l.id, { ignorado: true });
      const n = linhasSel.length;
      limpar();
      return `${n} linha(s) marcada(s) como ignorada(s).`;
    });

  // ---- Render ----
  const ajudaDock = !temDoisLados
    ? 'Marque linhas nos dois lados. Elas podem ser várias de cada lado.'
    : diferencaSel !== 0
      ? `Diferença de ${reais(Math.abs(diferencaSel))} — o par só fecha com valores iguais no centavo.`
      : 'Valores iguais no centavo: pronto para conciliar.';

  return (
    <>
      <PageHeader
        title="Conciliação Bancária"
        subtitle="O que foi lançado no sistema confrontado com o extrato do banco. Marque os dois lados e confirme o par."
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
      {aviso && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          {aviso}
        </div>
      )}
      {resultado && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          <p>
            <strong>{resultado.novas}</strong> transação(ões) importada(s) de {resultado.lidas} lidas
            {resultado.repetidas > 0 && ` · ${resultado.repetidas} já existiam (não duplicadas)`}
            {resultado.periodo.inicial &&
              ` · período ${dataBr(resultado.periodo.inicial)} a ${dataBr(resultado.periodo.final ?? resultado.periodo.inicial)}`}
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

      {/* Filtros: a conta antes das datas, porque é o recorte principal. */}
      <div className="mb-4 flex flex-wrap items-end gap-3">
        {contas.length > 0 && (
          <div className="w-64">
            <Select
              label="Conta bancária"
              name="contaBancariaId"
              value={contaBancariaId}
              onChange={(ev) => setContaBancariaId(ev.target.value)}
              options={[
                { value: '', label: 'Todas as contas do ajuste' },
                ...contas.map((c) => ({ value: c.id, label: c.apelido || `${c.conta} — ${rotuloBanco(c.banco)}` })),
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
        {podeEditar && pareceTransf.length > 0 && (
          <Button
            variant="secondary"
            onClick={selecionarTransferencias}
            disabled={ocupado}
            className="ml-auto"
            title='Marca as linhas do extrato que parecem aplicação ou resgate automático ("BB RENDE FÁCIL")'
          >
            <ArrowLeftRight className="h-4 w-4" />
            Marcar aplicações/resgates ({pareceTransf.length})
          </Button>
        )}
        {podeEditar && comSugestao.length > 0 && (
          <Button variant="secondary" onClick={conciliarSugeridas} disabled={ocupado} className={pareceTransf.length > 0 ? '' : 'ml-auto'}>
            <CheckCheck className="h-4 w-4" />
            Conciliar todas as sugeridas ({comSugestao.length})
          </Button>
        )}
      </div>

      {/* Os totais — "quanto falta" em segundos. */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi rotulo="Sistema" valor={reais(totalSis)} legenda="receitas − pagamentos no período" />
        <Kpi rotulo="Extrato" valor={reais(totalExt)} legenda="créditos − débitos (sem ignorados)" />
        <Kpi
          rotulo="Diferença"
          valor={reais(totalSis - totalExt)}
          legenda={totalSis === totalExt ? 'sistema e extrato batem' : 'sistema − extrato'}
          tom={totalSis === totalExt ? 'ok' : 'atencao'}
        />
        <Kpi rotulo="Pares conciliados" valor={String(pares)} legenda={`${linhas.filter((l) => l.grupo).length} linha(s) do extrato`} />
        <Kpi
          rotulo="Pendentes"
          valor={String(extPend.length + sisPend.length)}
          legenda={`${extPend.length} no extrato · ${sisPend.length} no sistema`}
        />
      </div>

      {carregando ? (
        <div className="py-12 text-center">
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-brand-500" />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* ---- Sistema ---- */}
          <Coluna
            titulo="Lançamentos do sistema"
            subtitulo="Pagamentos e receitas desta parceria no período."
            filtro={filtroSis}
            filtros={['pendentes', 'conciliados', 'todos']}
            onFiltro={setFiltroSis}
            busca={buscaSis}
            onBusca={setBuscaSis}
            contagem={`${sisPend.length} pendente(s) · ${lancamentos.length - sisPend.length} conciliado(s)`}
            todos={
              podeEditar
                ? {
                    marcados: marcaveisSis.filter((k) => selSis.has(k)).length,
                    total: marcaveisSis.length,
                    onAlternar: () => alternarTodos(marcaveisSis, selSis, setSelSis),
                  }
                : undefined
            }
          >
            {visSis.length === 0 ? (
              <Vazio>
                {lancamentos.length === 0
                  ? 'Nenhum pagamento ou receita lançado no período. Se o que você procura é de outro período, ajuste o De e o Até.'
                  : 'Nenhum lançamento neste filtro.'}
              </Vazio>
            ) : (
              visSis.map((l) => {
                const k = chaveLanc(l);
                const sel = selSis.has(k);
                return (
                  <Linha
                    key={k}
                    selecionada={sel}
                    grupo={l.grupo}
                    sugerida={!l.grupo && sugeridos.has(k)}
                    habilitada={podeEditar && !l.grupo}
                    onAlternar={() => alternarSis(l)}
                    data={l.data}
                    titulo={l.descricao}
                    sub={ROTULO_TIPO_LANCAMENTO[l.tipo]}
                    valor={sinalDoTipo(l.tipo) * l.valor}
                    onDesfazer={podeEditar && l.grupo ? () => desfazer(l.grupo!) : undefined}
                    ocupado={ocupado}
                  />
                );
              })
            )}
          </Coluna>

          {/* ---- Extrato ---- */}
          <Coluna
            titulo="Extrato do banco (OFX)"
            subtitulo="As transações como o banco as registrou."
            filtro={filtroExt}
            filtros={['pendentes', 'conciliados', 'ignorados', 'todos']}
            onFiltro={setFiltroExt}
            busca={buscaExt}
            onBusca={setBuscaExt}
            contagem={`${extPend.length} pendente(s) · ${linhas.filter((l) => l.grupo).length} conciliada(s) · ${linhas.filter((l) => l.ignorado).length} ignorada(s)`}
            todos={
              podeEditar
                ? {
                    marcados: marcaveisExt.filter((id) => selExt.has(id)).length,
                    total: marcaveisExt.length,
                    onAlternar: () => alternarTodos(marcaveisExt, selExt, setSelExt),
                  }
                : undefined
            }
          >
            {linhas.length === 0 ? (
              <Vazio>
                {contasExtrato.length > 0 ? (
                  <>
                    <span className="block text-ink-600 dark:text-ink-300">
                      O extrato importado é de outra conta: {rotuloContas(contasExtrato)}.
                    </span>
                    Esta parceria só mostra o extrato das contas que ela declara, em{' '}
                    <strong>Ajuste → Fontes de Recursos e Contas</strong>.
                  </>
                ) : (
                  'Nenhum extrato importado. Baixe o OFX no internet banking e use o botão "Importar OFX".'
                )}
              </Vazio>
            ) : visExt.length === 0 ? (
              <Vazio>{filtroExt === 'pendentes' ? 'Nada a conciliar no extrato. Tudo conferido.' : 'Nenhuma linha neste filtro.'}</Vazio>
            ) : (
              visExt.map((l) => (
                <Linha
                  key={l.id}
                  selecionada={selExt.has(l.id)}
                  grupo={l.grupo}
                  ignorada={l.ignorado}
                  habilitada={podeEditar && !l.grupo && !l.ignorado}
                  onAlternar={() => alternarExt(l)}
                  data={l.data}
                  titulo={l.descricao}
                  sub={
                    l.ignorado
                      ? 'Ignorada'
                      : !l.grupo && l.sugestao
                        ? `Sugestão: ${l.sugestao.descricao}`
                        : l.pareceTransferencia
                          ? 'Parece aplicação/resgate automático — lance como transferência'
                          : undefined
                  }
                  subTom={!l.grupo && l.sugestao ? 'sugestao' : l.pareceTransferencia ? 'transf' : undefined}
                  valor={l.valor}
                  onDesfazer={podeEditar && l.grupo ? () => desfazer(l.grupo!) : undefined}
                  onIgnorar={podeEditar && !l.grupo ? () => ignorar(l, !l.ignorado) : undefined}
                  rotuloIgnorar={l.ignorado ? 'Reabrir' : 'Ignorar'}
                  ocupado={ocupado}
                />
              ))
            )}
          </Coluna>
        </div>
      )}

      {/* O painel de soma: a régua do par. */}
      {podeEditar && (
        <div className="sticky bottom-0 z-20 -mx-4 mt-4 border-t-2 border-brand-500 bg-white/95 px-4 py-3 shadow-[0_-6px_18px_rgba(15,23,42,0.08)] backdrop-blur dark:bg-ink-900/95 sm:-mx-6 sm:px-6">
          <div className="grid items-center gap-3 md:grid-cols-[1fr_1fr_1fr_auto]">
            <Soma rotulo="Selecionado no sistema" valor={reais(somaSelSis)} legenda={`${lancSel.length} lançamento(s)`} />
            <Soma rotulo="Selecionado no extrato" valor={reais(somaSelExt)} legenda={`${linhasSel.length} linha(s)`} />
            <Soma
              rotulo="Diferença"
              valor={reais(diferencaSel)}
              legenda="tem de ser zero para conciliar"
              tom={!temDoisLados ? undefined : diferencaSel === 0 ? 'ok' : 'erro'}
            />
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap gap-2">
                <Button onClick={conciliarSelecionados} disabled={!podeConciliar}>
                  {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                  Conciliar selecionados
                </Button>
                {linhasSel.length > 0 && lancSel.length === 0 && ajusteId && (
                  <Button
                    variant="secondary"
                    onClick={abrirTransferencia}
                    disabled={ocupado}
                    title="Aplicação/resgate automático (BB Rende Fácil) e transferência entre contas desta parceria: cria a transferência e já concilia"
                  >
                    <ArrowLeftRight className="h-4 w-4" />
                    Lançar como transferência
                  </Button>
                )}
                {linhasSel.length > 0 && lancSel.length === 0 && (
                  <Button variant="secondary" onClick={ignorarSelecionadas} disabled={ocupado} title="Tarifa e o que não tem par no sistema">
                    <Ban className="h-4 w-4" />
                    Ignorar
                  </Button>
                )}
                <Button variant="ghost" onClick={limpar} disabled={!selExt.size && !selSis.size}>
                  <X className="h-4 w-4" />
                  Limpar
                </Button>
              </div>
              <p className={cn('text-xs', temDoisLados && diferencaSel !== 0 ? 'text-red-600 dark:text-red-400' : 'text-ink-400')}>
                {ajudaDock}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 space-y-1 text-xs text-ink-400">
        <p>
          <strong>Par de muitos para muitos.</strong> Marque quantas linhas precisar de cada lado — a TED que paga duas
          notas, a folha paga em vários PIX. O par só se confirma com as somas iguais no centavo, e{' '}
          <strong>Desfazer</strong> desfaz o par inteiro.
        </p>
        <p>
          <strong>Sugestão</strong> é só sugestão: marcar a linha do extrato marca junto o lançamento sugerido, e
          &quot;Conciliar todas as sugeridas&quot; confirma de uma vez as que estão na tela. Sem sugestão quer dizer que
          o lançamento não existe — falta lançá-lo — ou que há mais de um idêntico.
        </p>
        <p>
          <strong>Lançar como transferência</strong> é para a aplicação e o resgate automáticos (BB Rende Fácil) e a
          transferência entre contas desta parceria: não são pagamento nem receita, mas mudam o saldo de cada conta. A
          transferência é criada e já sai conciliada. O <strong>rendimento</strong> da aplicação é receita (aplicações
          financeiras): lance-o em Receitas e concilie normalmente.
        </p>
        <p>
          <strong>Ignorar</strong> fica para o que não tem par e não deve ter, como a tarifa sem lançamento.{' '}
          <strong>Reimportar é seguro:</strong> o sistema reconhece as transações que já entraram.
        </p>
      </div>

      <Modal
        open={!!transf}
        onClose={() => setTransf(null)}
        title="Lançar como transferência entre contas"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setTransf(null)} disabled={ocupado}>
              Cancelar
            </Button>
            <Button onClick={lancarTransferencias} disabled={ocupado || !transf?.contrapartidaId}>
              {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowLeftRight className="h-4 w-4" />}
              Lançar e conciliar {linhasSel.length}
            </Button>
          </>
        }
      >
        {transf && (
          <div className="space-y-4 text-sm text-ink-600 dark:text-ink-300">
            <p>
              Cada linha marcada vira uma transferência e já sai conciliada com ela.{' '}
              {contaDoExtrato ? (
                <>
                  Extrato da conta <strong>{contaDoExtrato.apelido || `${contaDoExtrato.conta} (${contaDoExtrato.contaTipo === 2 ? 'aplicação' : 'corrente'})`}</strong>.
                </>
              ) : (
                <>O servidor identifica a conta do extrato pelos números; se houver dúvida, escolha a conta no filtro.</>
              )}
            </p>
            {contrapartidas.length === 0 ? (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                Esta parceria não declara outra conta do cadastro. Cadastre a conta de aplicação em Cadastro → Financeiro →
                Contas Bancárias (mesmo número da corrente, tipo <strong>Investimento</strong>, mesma fonte) e declare-a em
                Ajuste → Fontes de Recursos e Contas.
              </p>
            ) : (
              <Select
                label="A outra conta *"
                name="contrapartida"
                value={transf.contrapartidaId}
                onChange={(e) => setTransf({ contrapartidaId: e.target.value })}
                options={contrapartidas.map((c) => ({
                  value: c.id,
                  label: `${c.apelido || c.conta} — ${c.contaTipo === 2 ? 'aplicação' : 'corrente'} · ${rotuloBanco(c.banco)}`,
                }))}
                placeholder="Escolha..."
              />
            )}
            <ul className="space-y-1 rounded-lg border border-ink-200 px-3 py-2 text-xs dark:border-ink-700">
              {debitosSel.length > 0 && (
                <li>
                  <strong>{debitosSel.length}</strong> débito(s), {formatarMoeda(Math.abs(somaExtrato(debitosSel)) / 100)}: saem desta
                  conta para a outra (aplicação).
                </li>
              )}
              {creditosSel.length > 0 && (
                <li>
                  <strong>{creditosSel.length}</strong> crédito(s), {formatarMoeda(somaExtrato(creditosSel) / 100)}: voltam da outra
                  conta para esta (resgate).
                </li>
              )}
            </ul>
            <p className="text-xs text-ink-400">
              Não é receita nem despesa e não vai ao Tribunal; o saldo de cada conta muda na Disponibilidade da prestação.
              Para corrigir, desfaça o par e exclua a transferência em Execução → Financeiro → Transferências entre Contas.
            </p>
          </div>
        )}
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------------------

function Kpi({ rotulo, valor, legenda, tom }: { rotulo: string; valor: string; legenda: string; tom?: 'ok' | 'atencao' }) {
  return (
    <div
      className={cn(
        'rounded-xl border bg-white px-4 py-3 dark:bg-ink-900',
        tom === 'ok'
          ? 'border-emerald-300 dark:border-emerald-500/40'
          : tom === 'atencao'
            ? 'border-amber-300 dark:border-amber-500/40'
            : 'border-ink-200 dark:border-ink-700',
      )}
    >
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">{rotulo}</p>
      <p
        className={cn(
          'mt-0.5 text-lg font-semibold tabular-nums',
          tom === 'ok' ? 'text-emerald-700 dark:text-emerald-300' : tom === 'atencao' ? 'text-amber-700 dark:text-amber-300' : 'text-ink-800 dark:text-ink-100',
        )}
      >
        {valor}
      </p>
      <p className="text-xs text-ink-400">{legenda}</p>
    </div>
  );
}

function Soma({ rotulo, valor, legenda, tom }: { rotulo: string; valor: string; legenda: string; tom?: 'ok' | 'erro' }) {
  return (
    <div
      className={cn(
        'rounded-lg border px-3 py-2',
        tom === 'ok'
          ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-500/10'
          : tom === 'erro'
            ? 'border-red-300 bg-red-50 dark:bg-red-500/10'
            : 'border-ink-200 bg-ink-50/60 dark:border-ink-700 dark:bg-ink-800/40',
      )}
    >
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">{rotulo}</p>
      <p
        className={cn(
          'text-right text-base font-semibold tabular-nums',
          tom === 'ok' ? 'text-emerald-700 dark:text-emerald-300' : tom === 'erro' ? 'text-red-700 dark:text-red-300' : 'text-ink-800 dark:text-ink-100',
        )}
      >
        {valor}
      </p>
      <p className="text-xs text-ink-400">{legenda}</p>
    </div>
  );
}

const ROTULO_FILTRO: Record<FiltroLado, string> = {
  pendentes: 'A conciliar',
  conciliados: 'Conciliados',
  ignorados: 'Ignorados',
  todos: 'Todos',
};

function Coluna(props: {
  titulo: string;
  subtitulo: string;
  filtro: FiltroLado;
  filtros: FiltroLado[];
  onFiltro: (f: FiltroLado) => void;
  busca: string;
  onBusca: (v: string) => void;
  contagem: string;
  todos?: { marcados: number; total: number; onAlternar: () => void };
  children: React.ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-ink-200 bg-white dark:border-ink-700 dark:bg-ink-900">
      <header className="border-b border-ink-100 px-4 py-3 dark:border-ink-800">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink-800 dark:text-ink-100">{props.titulo}</h2>
          <span className="text-xs text-ink-400">{props.contagem}</span>
        </div>
        <p className="text-xs text-ink-400">{props.subtitulo}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label className="relative min-w-[10rem] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400" />
            <input
              type="search"
              value={props.busca}
              onChange={(e) => props.onBusca(e.target.value)}
              placeholder="Buscar por descrição ou valor"
              aria-label={`Buscar em ${props.titulo}`}
              className="focus-ring w-full rounded-lg border border-ink-200 bg-white py-1.5 pl-8 pr-2 text-sm dark:border-ink-700 dark:bg-ink-900"
            />
          </label>
          <div className="flex rounded-lg border border-ink-200 p-0.5 dark:border-ink-700" role="group">
            {props.filtros.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={props.filtro === f}
                onClick={() => props.onFiltro(f)}
                className={cn(
                  'focus-ring rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  props.filtro === f ? 'bg-brand-500 text-white' : 'text-ink-600 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800',
                )}
              >
                {ROTULO_FILTRO[f]}
              </button>
            ))}
          </div>
        </div>
      </header>
      {props.todos && props.todos.total > 0 && <MarcarTodos {...props.todos} />}
      <div className="max-h-[56vh] overflow-y-auto">{props.children}</div>
    </section>
  );
}

/** A caixa do cabeçalho: cheia, vazia ou parcial (o traço do `indeterminate`). */
function MarcarTodos({ marcados, total, onAlternar }: { marcados: number; total: number; onAlternar: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const todos = marcados === total;
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = marcados > 0 && !todos;
  }, [marcados, todos]);
  return (
    <label className="flex cursor-pointer items-center gap-2 border-b border-l-4 border-ink-100 border-l-transparent bg-ink-50/60 px-3 py-1.5 text-xs text-ink-600 dark:border-ink-800 dark:bg-ink-800/30 dark:text-ink-300">
      <input
        ref={ref}
        type="checkbox"
        checked={todos}
        onChange={onAlternar}
        className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500"
      />
      {todos ? 'Desmarcar' : 'Marcar'} todos os {total} visíveis
      {marcados > 0 && !todos && <span className="text-ink-400">· {marcados} marcado(s)</span>}
    </label>
  );
}

function Vazio({ children }: { children: React.ReactNode }) {
  return <div className="px-4 py-10 text-center text-sm text-ink-400">{children}</div>;
}

function Linha(props: {
  selecionada: boolean;
  grupo: { id: string; numero: number } | null;
  sugerida?: boolean;
  ignorada?: boolean;
  habilitada: boolean;
  onAlternar: () => void;
  data: string;
  titulo: string;
  sub?: string;
  subTom?: 'sugestao' | 'transf';
  valor: number;
  onDesfazer?: () => void;
  onIgnorar?: () => void;
  rotuloIgnorar?: string;
  ocupado: boolean;
}) {
  const { grupo } = props;
  return (
    <div
      className={cn(
        'grid grid-cols-[1.25rem_4.5rem_minmax(0,1fr)_auto] items-center gap-2 border-b border-l-4 border-ink-100 border-l-transparent px-3 py-2 text-sm last:border-b-0 dark:border-ink-800',
        grupo && corPar(grupo.numero),
        props.selecionada && 'bg-brand-50 outline outline-1 outline-brand-400 dark:bg-brand-500/15',
        props.sugerida && !props.selecionada && 'bg-amber-50/60 dark:bg-amber-500/5',
        props.ignorada && 'opacity-60',
        props.habilitada && 'cursor-pointer hover:bg-ink-50 dark:hover:bg-ink-800/40',
      )}
      onClick={props.habilitada ? props.onAlternar : undefined}
    >
      <input
        type="checkbox"
        checked={props.selecionada}
        disabled={!props.habilitada}
        onChange={props.onAlternar}
        onClick={(e) => e.stopPropagation()}
        aria-label={`Selecionar ${props.titulo}`}
        className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500 disabled:opacity-30"
      />
      <span className="text-xs tabular-nums text-ink-500 dark:text-ink-400">{dataBr(props.data)}</span>
      <span className="min-w-0">
        <span className="block truncate text-ink-800 dark:text-ink-100" title={props.titulo}>
          {props.titulo}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
          {grupo && (
            <span className={cn('rounded px-1.5 py-0.5 font-semibold', seloPar(grupo.numero))}>P{grupo.numero}</span>
          )}
          {props.sub && (
            <span
              className={cn('truncate', props.subTom === 'sugestao'
                  ? 'text-amber-700 dark:text-amber-300'
                  : props.subTom === 'transf'
                    ? 'text-sky-700 dark:text-sky-300'
                    : 'text-ink-400')}
              title={props.sub}
            >
              {props.sub}
            </span>
          )}
          {props.onDesfazer && (
            <button
              type="button"
              disabled={props.ocupado}
              onClick={(e) => {
                e.stopPropagation();
                props.onDesfazer!();
              }}
              className="inline-flex items-center gap-0.5 text-ink-500 hover:text-ink-800 hover:underline dark:text-ink-400 dark:hover:text-ink-100"
            >
              <RotateCcw className="h-3 w-3" /> Desfazer
            </button>
          )}
          {props.onIgnorar && (
            <button
              type="button"
              disabled={props.ocupado}
              onClick={(e) => {
                e.stopPropagation();
                props.onIgnorar!();
              }}
              title="Tarifa, rendimento, transferência entre contas próprias"
              className="inline-flex items-center gap-0.5 text-ink-500 hover:text-ink-800 hover:underline dark:text-ink-400 dark:hover:text-ink-100"
            >
              <Ban className="h-3 w-3" /> {props.rotuloIgnorar}
            </button>
          )}
        </span>
      </span>
      <span
        className={cn(
          'whitespace-nowrap text-right font-semibold tabular-nums',
          props.valor < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400',
        )}
      >
        {formatarMoeda(props.valor)}
      </span>
    </div>
  );
}
