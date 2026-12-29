import { useMemo, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Loader2, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { dataBr, formatarMoeda, mascaraMoeda, moedaParaNumero } from '@/lib/masks';
import { janelaDoExercicio, rotuloJanela } from '@/types/planoAplicacao';
import { conferirTotalDoPlano } from '@/types/totalDoPlano';
import { extrairMensagemErro } from '@/services/http';
import { copiarPlanoExercicio, exerciciosDoPlano, salvarPlanoDigitado } from '@/services/ajusteCsv.service';
import { CopiarExercicio } from './CopiarExercicio';
import { PLANO_PADRAO } from '@/lib/planoPadrao';
import { SelectDominio } from '@/components/ui/SelectDominio';
import { CATEGORIA_DESPESA } from '@/lib/dominiosFaseV';
import { apenasDigitos } from '@/lib/masks';
import type { PlanoItem } from '@/types/ajusteCsv';

/** Uma classificação AUDESP da subcategoria, com o valor mensal dela. */
interface Classe {
  id: string;
  categoriaDespesa: string;
  valor: string;
}

/**
 * Linha da grade: uma subcategoria e as classificações AUDESP dela.
 *
 * **Normalmente uma, às vezes mais.** O item 1.2 "Benefícios" do plano de
 * trabalho é vale-alimentação **e** vale-transporte, e o AUDESP os recebe como
 * duas linhas com o mesmo código: cada classificação tem o seu valor, e é por
 * ela que a nota fiscal se reconhece no plano. Uma classificação só obrigaria
 * a partir o item em dois e renumerar o quadro inteiro.
 */
interface Linha {
  id: string;
  subcategoria: string;
  classes: Classe[];
}

interface Grupo {
  id: string;
  categoria: string;
  linhas: Linha[];
}

let seq = 0;
const novoId = () => `l${++seq}`;
const novaClasse = (categoriaDespesa = '', valor = ''): Classe => ({ id: novoId(), categoriaDespesa, valor });
const novaLinha = (subcategoria = ''): Linha => ({ id: novoId(), subcategoria, classes: [novaClasse()] });

/**
 * Monta os grupos a partir do que está gravado, preservando a ordem.
 *
 * Sem plano gravado, o modelo de 16 seções entra como **semente** — é o que a
 * maioria usa, e começar de uma folha em branco daria mais trabalho que a
 * planilha que o sistema veio substituir.
 */
function gruposIniciais(itens: PlanoItem[]): Grupo[] {
  if (!itens.length) {
    return PLANO_PADRAO.map((g) => ({
      id: novoId(),
      categoria: g.categoria,
      linhas: g.subcategorias.map((s) => novaLinha(s)),
    }));
  }

  /*
   * O plano é gravado mês a mês; aqui interessa o mensal. Uso o **maior** valor
   * do ano, e não a média: um plano importado por CSV pode ter meses zerados
   * (vigência começando em julho), e a média mostraria um número que não
   * corresponde a mês nenhum.
   */
  // categoria → subcategoria → classificação AUDESP → maior valor mensal.
  // A classificação entra na chave: juntar por subcategoria só fundiria o
  // vale-alimentação com o vale-transporte, e o segundo sumiria ao salvar.
  const porGrupo = new Map<string, Map<string, Map<string, number>>>();
  for (const i of itens) {
    if (!porGrupo.has(i.categoria)) porGrupo.set(i.categoria, new Map());
    const linhas = porGrupo.get(i.categoria)!;
    if (!linhas.has(i.subcategoria)) linhas.set(i.subcategoria, new Map());
    const classes = linhas.get(i.subcategoria)!;
    const cat = i.categoriaDespesaTipo != null ? String(i.categoriaDespesaTipo) : '';
    classes.set(cat, Math.max(classes.get(cat) ?? 0, i.valor));
  }

  return [...porGrupo.entries()].map(([categoria, linhas]) => ({
    id: novoId(),
    categoria,
    linhas: [...linhas.entries()].map(([subcategoria, classes]) => ({
      id: novoId(),
      subcategoria,
      classes: [...classes.entries()].map(([cat, valor]) =>
        novaClasse(cat, valor ? valor.toFixed(2).replace('.', ',') : ''),
      ),
    })),
  }));
}

/**
 * Plano de Aplicação digitado, no formato do papel.
 *
 * Antes só havia importação de CSV, o que obrigava quem tem o plano numa
 * planilha comum — ou no PDF do ajuste — a montar um arquivo só para o sistema.
 * O CSV continua: é o caminho de quem tem valor variando mês a mês.
 *
 * Digita-se **um valor mensal por rubrica**, e o anual é mensal × 12 — que é
 * como o modelo é preenchido. Quem precisa de meses diferentes entre si usa o
 * CSV; misturar as duas formas na mesma grade daria 12 colunas para preencher
 * um plano que, na prática, repete o mesmo número doze vezes.
 *
 * **As categorias e subcategorias são editáveis, e isso é o ponto.** Não existe
 * padrão: o modelo de 16 seções é o arranjo mais comum, mas cada entidade
 * apresenta o plano do seu jeito. A primeira versão desta tela travava no
 * modelo — e deixava de fora exatamente quem já tinha o plano pronto.
 */
export function PlanoDigitado({
  ajusteId,
  itens,
  anoSugerido,
  vigenciaInicial,
  vigenciaFinal,
  valorDoAjuste,
  onSalvo,
}: {
  ajusteId: string;
  /** O plano já gravado — a grade abre preenchida com ele. */
  itens: PlanoItem[];
  anoSugerido: number;
  /** A vigência do ajuste: é ela que diz quantas competências o ano tem. */
  vigenciaInicial: string | null;
  vigenciaFinal: string | null;
  /** Quanto o ajuste vale hoje, já com os aditivos — a conta vem do servidor. */
  valorDoAjuste: number;
  onSalvo: () => void;
}) {
  const [ano, setAno] = useState(String(itens[0]?.ano ?? anoSugerido));
  const [grupos, setGrupos] = useState<Grupo[]>(() => gruposIniciais(itens));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  /*
   * Quantas competências este exercício tem, segundo a vigência do ajuste.
   *
   * **O anual não é mensal × 12** quando a parceria começa ou termina no meio
   * do ano: um convênio de 01/06/2026 a 31/05/2027 tem sete competências em
   * 2026 e cinco em 2027. Multiplicar por doze declararia mais que o pactuado —
   * o total do exercício não bateria com o valor global do ajuste, e a
   * conferência "execução × plano" compararia a despesa real contra um teto que
   * não existe.
   */
  const janela = useMemo(
    () => janelaDoExercicio(Number(ano), vigenciaInicial, vigenciaFinal),
    [ano, vigenciaInicial, vigenciaFinal],
  );
  const meses = janela?.meses ?? 12;

  const mensalDaClasse = (c: Classe) => moedaParaNumero(c.valor || '');
  const mensalDe = (l: Linha) => l.classes.reduce((s, c) => s + mensalDaClasse(c), 0);
  const totalMensal = grupos.reduce(
    (s, g) => s + g.linhas.reduce((t, l) => t + mensalDe(l), 0),
    0,
  );

  /**
   * O total do plano **inteiro** contra o valor do ajuste.
   *
   * Três cuidados, e cada um corrige uma leitura errada:
   *
   * 1. soma **todos os exercícios**, não só o que está na tela. O valor global
   *    cobre a vigência inteira, e uma vigência que atravessa dois anos tem
   *    plano em cada um — comparar só este ano acusaria de faltar metade;
   * 2. o exercício em edição entra pelo que está **sendo digitado**, não pelo
   *    que está gravado: o aviso precisa responder enquanto se digita;
   * 3. multiplica pelas competências do exercício, que não são sempre doze.
   */
  const conferencia = useMemo(() => {
    const deOutrosAnos = itens
      .filter((i) => i.ano !== Number(ano))
      .reduce((s, i) => s + i.valor, 0);
    return conferirTotalDoPlano(deOutrosAnos + totalMensal * meses, valorDoAjuste);
  }, [itens, ano, totalMensal, meses, valorDoAjuste]);

  const alterarGrupo = (gid: string, parcial: Partial<Grupo>) =>
    setGrupos((gs) => gs.map((g) => (g.id === gid ? { ...g, ...parcial } : g)));

  const alterarLinha = (gid: string, lid: string, parcial: Partial<Linha>) =>
    setGrupos((gs) =>
      gs.map((g) =>
        g.id === gid
          ? { ...g, linhas: g.linhas.map((l) => (l.id === lid ? { ...l, ...parcial } : l)) }
          : g,
      ),
    );

  const alterarClasse = (gid: string, lid: string, cid: string, parcial: Partial<Classe>) =>
    setGrupos((gs) =>
      gs.map((g) =>
        g.id === gid
          ? {
              ...g,
              linhas: g.linhas.map((l) =>
                l.id === lid
                  ? { ...l, classes: l.classes.map((c) => (c.id === cid ? { ...c, ...parcial } : c)) }
                  : l,
              ),
            }
          : g,
      ),
    );

  const acrescentarClasse = (gid: string, l: Linha) =>
    alterarLinha(gid, l.id, { classes: [...l.classes, novaClasse()] });

  const removerClasse = (gid: string, l: Linha, cid: string) =>
    alterarLinha(gid, l.id, { classes: l.classes.filter((c) => c.id !== cid) });

  /**
   * Troca dois itens de lugar numa lista.
   *
   * Reordenar é o par que faltava da coluna `ordem`: o servidor passou a
   * guardar a ordem digitada, mas o formulário não tinha como mudá-la — então
   * "salve de novo para assumir a ordem" só servia a quem redigitasse tudo.
   */
  const trocar = <T,>(lista: T[], i: number, j: number): T[] => {
    if (j < 0 || j >= lista.length) return lista;
    const copia = [...lista];
    [copia[i], copia[j]] = [copia[j], copia[i]];
    return copia;
  };

  const moverGrupo = (gi: number, passo: -1 | 1) => setGrupos((gs) => trocar(gs, gi, gi + passo));

  const moverLinha = (gid: string, li: number, passo: -1 | 1) =>
    setGrupos((gs) =>
      gs.map((g) => (g.id === gid ? { ...g, linhas: trocar(g.linhas, li, li + passo) } : g)),
    );

  async function salvar() {
    setErro(null);

    // Uma linha por classificação: é assim que o servidor grava e o AUDESP lê.
    const linhas = grupos.flatMap((g) =>
      g.linhas.flatMap((l) =>
        l.classes.map((c) => ({
          categoria: g.categoria.trim(),
          subcategoria: l.subcategoria.trim(),
          categoriaDespesaTipo: c.categoriaDespesa ? Number(apenasDigitos(c.categoriaDespesa)) : null,
          valorMensal: mensalDaClasse(c),
        })),
      ),
    );

    // Rubrica sem valor não é gravada — é linha do modelo que a entidade não
    // usa. Mas rubrica **com** valor e sem nome seria um número sem dono.
    const comValor = linhas.filter((l) => l.valorMensal > 0);
    if (!comValor.length) return setErro('Informe ao menos uma rubrica com valor maior que zero.');

    const semNome = comValor.filter((l) => !l.categoria || !l.subcategoria);
    if (semNome.length)
      return setErro('Há rubrica com valor e sem categoria ou subcategoria preenchida.');

    // A categoria AUDESP é o que liga o plano à execução: sem ela a rubrica
    // entra no plano e nenhuma nota fiscal consegue se reconhecer nela.
    const semCategoria = comValor.filter((l) => l.categoriaDespesaTipo == null);
    if (semCategoria.length)
      return setErro(
        `Informe a Categoria de Despesa AUDESP em: ${semCategoria.map((l) => l.subcategoria).join(', ')}.`,
      );

    // A mesma classificação duas vezes na mesma subcategoria é a mesma linha
    // partida: o servidor recusa, e a tela diz onde antes de enviar.
    const vistas = new Set<string>();
    for (const l of comValor) {
      const k = `${l.categoria}\u0000${l.subcategoria}\u0000${l.categoriaDespesaTipo}`;
      if (vistas.has(k))
        return setErro(
          `"${l.subcategoria}" tem a mesma Categoria de Despesa AUDESP duas vezes. Some os valores numa linha só.`,
        );
      vistas.add(k);
    }

    setSalvando(true);
    try {
      await salvarPlanoDigitado(ajusteId, { ano: Number(ano), itens: comValor });
      onSalvo();
    } catch (e) {
      setErro(extrairMensagemErro(e, 'Não foi possível salvar o plano.'));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="space-y-4">
      {erro && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-36">
          <Input
            label="Exercício *"
            name="ano"
            value={ano}
            onChange={(e) => setAno(e.target.value.replace(/\D/g, '').slice(0, 4))}
            inputMode="numeric"
          />
        </div>
        <CopiarExercicio
          rotulo="plano"
          carregarExercicios={() => exerciciosDoPlano(ajusteId)}
          copiar={(p) => copiarPlanoExercicio(ajusteId, p)}
          onCopiado={onSalvo}
        />
        <p className="max-w-xl pb-2.5 text-xs text-ink-400">
          Informe a <strong>Categoria de Despesa AUDESP</strong> e o valor <strong>mensal</strong> de
          cada rubrica. O anual é o mensal × {meses}, e as {meses} competências são gravadas ao
          salvar. Rubrica em branco não é gravada — as linhas do modelo que você não usar podem
          ficar vazias, ou ser removidas.
        </p>
      </div>

      {/*
        O período que o exercício cobre, à vista.

        O multiplicador do anual deixou de ser sempre doze, e um número
        diferente do esperado sem explicação parece defeito. Quando a vigência
        recorta o ano, a faixa diz de onde vem o recorte; quando o ano é cheio,
        ela não aparece — aviso que se repete em toda tela deixa de ser lido.
      */}
      {janela?.parcial && (
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-xl border border-brand-200 bg-brand-50/60 px-3 py-2 text-sm dark:border-brand-500/30 dark:bg-brand-500/10">
          <span className="font-medium text-ink-800 dark:text-ink-100">
            Período do exercício: {rotuloJanela(Number(ano), janela)}
          </span>
          <span className="text-xs text-ink-500 dark:text-ink-400">
            — a vigência do ajuste ({dataBr(vigenciaInicial)} a {dataBr(vigenciaFinal)}) não cobre o
            ano inteiro, então o anual é o mensal × {meses}.
          </span>
        </div>
      )}

      {/*
        Exercício fora da vigência não é plano menor: é plano de um ano em que a
        parceria não existe. O servidor recusa; a tela avisa antes de digitar
        trinta rubricas para levar um erro no fim.
      */}
      {!janela && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            O exercício {ano} está fora da vigência do ajuste ({dataBr(vigenciaInicial)} a{' '}
            {dataBr(vigenciaFinal)}). Corrija o exercício, ou a vigência na aba Dados.
          </span>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-ink-200 dark:border-ink-700">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-ink-50/70 text-left text-[11px] uppercase tracking-wide text-ink-400 dark:bg-ink-800/40">
            <tr>
              <th className="px-3 py-2 font-medium">Categorias e subcategorias da despesa</th>
              <th className="w-64 px-3 py-2 font-medium">Categoria Despesa AUDESP</th>
              <th className="w-40 px-3 py-2 text-right font-medium">Mensal (R$)</th>
              <th className="w-40 px-3 py-2 text-right font-medium">Anual (R$)</th>
              <th className="w-10 px-2 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100 dark:divide-ink-800">
            {grupos.map((g, gi) => {
              const subtotal = g.linhas.reduce((s, l) => s + mensalDe(l), 0);
              return [
                // A linha do grupo é só totalizador — o valor se digita na
                // subcategoria, como no modelo. Somar aqui e ali daria dois
                // lugares para o mesmo número, e eles divergiriam.
                <tr key={g.id} className="bg-ink-50/70 font-semibold dark:bg-ink-800/40">
                  <td className="px-3 py-1.5">
                    <div className="flex items-center gap-2">
                      <span className="shrink-0 text-ink-500 dark:text-ink-400">{gi + 1}.</span>
                      <Input
                        name={`cat-${g.id}`}
                        value={g.categoria}
                        onChange={(e) => alterarGrupo(g.id, { categoria: e.target.value })}
                        placeholder="Nome da categoria"
                      />
                    </div>
                  </td>
                  <td />
                  <td className="px-3 py-1.5 text-right tabular-nums text-ink-800 dark:text-ink-100">
                    {formatarMoeda(subtotal)}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums text-ink-800 dark:text-ink-100">
                    {formatarMoeda(subtotal * meses)}
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="flex items-center justify-center gap-0.5">
                      <Seta
                        titulo="Subir a categoria"
                        desabilitada={gi === 0}
                        onClick={() => moverGrupo(gi, -1)}
                        children={<ChevronUp className="h-4 w-4" />}
                      />
                      <Seta
                        titulo="Descer a categoria"
                        desabilitada={gi === grupos.length - 1}
                        onClick={() => moverGrupo(gi, 1)}
                        children={<ChevronDown className="h-4 w-4" />}
                      />
                    <button
                      type="button"
                      title="Remover a categoria inteira"
                      onClick={() => setGrupos((gs) => gs.filter((x) => x.id !== g.id))}
                      className="focus-ring rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    </div>
                  </td>
                </tr>,

                ...g.linhas.flatMap((l, li) =>
                  l.classes.map((c, ci) => {
                    const mensal = mensalDaClasse(c);
                    const primeira = ci === 0;
                    return (
                      <tr key={c.id} className="hover:bg-ink-50/70 dark:hover:bg-ink-800/30">
                        <td className="px-3 py-1.5">
                          {primeira ? (
                            <div className="flex items-center gap-2 pl-6">
                              <span className="shrink-0 text-xs text-ink-400">
                                {gi + 1}.{li + 1}
                              </span>
                              <Input
                                name={`sub-${l.id}`}
                                value={l.subcategoria}
                                onChange={(e) => alterarLinha(g.id, l.id, { subcategoria: e.target.value })}
                                placeholder="Nome da subcategoria"
                              />
                            </div>
                          ) : (
                            // As classificações seguintes repetem o número do
                            // item, como no AUDESP: é o mesmo 1.2, com outra
                            // classificação e outro valor.
                            <div className="flex items-center gap-2 pl-6 text-xs text-ink-400">
                              <span className="shrink-0">
                                {gi + 1}.{li + 1}
                              </span>
                              <span className="truncate italic">
                                {l.subcategoria || 'mesma subcategoria'} — outra classificação
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-1.5">
                          <SelectDominio
                            name={`audesp-${c.id}`}
                            value={apenasDigitos(c.categoriaDespesa)}
                            onChange={(v) => alterarClasse(g.id, l.id, c.id, { categoriaDespesa: v })}
                            options={CATEGORIA_DESPESA}
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <Input
                            name={`valor-${c.id}`}
                            value={c.valor}
                            onChange={(e) => alterarClasse(g.id, l.id, c.id, { valor: mascaraMoeda(e.target.value) })}
                            placeholder="0,00"
                            inputMode="numeric"
                            className="text-right"
                          />
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums text-ink-500 dark:text-ink-400">
                          {mensal > 0 ? formatarMoeda(mensal * meses) : '—'}
                        </td>
                        <td className="px-2 py-1.5">
                          {primeira ? (
                            <div className="flex items-center justify-center gap-0.5">
                              <Seta
                                titulo="Subir a subcategoria"
                                desabilitada={li === 0}
                                onClick={() => moverLinha(g.id, li, -1)}
                                children={<ChevronUp className="h-4 w-4" />}
                              />
                              <Seta
                                titulo="Descer a subcategoria"
                                desabilitada={li === g.linhas.length - 1}
                                onClick={() => moverLinha(g.id, li, 1)}
                                children={<ChevronDown className="h-4 w-4" />}
                              />
                              <button
                                type="button"
                                title="Acrescentar outra Categoria de Despesa AUDESP nesta subcategoria"
                                aria-label="Acrescentar outra Categoria de Despesa AUDESP nesta subcategoria"
                                onClick={() => acrescentarClasse(g.id, l)}
                                className="focus-ring rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-brand-500/10"
                              >
                                <Plus className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Remover a subcategoria"
                                onClick={() => alterarGrupo(g.id, { linhas: g.linhas.filter((x) => x.id !== l.id) })}
                                className="focus-ring rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end">
                              <button
                                type="button"
                                title="Remover esta classificação"
                                aria-label="Remover esta classificação"
                                onClick={() => removerClasse(g.id, l, c.id)}
                                className="focus-ring rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  }),
                ),

                <tr key={`${g.id}-add`}>
                  <td colSpan={5} className="px-3 pb-2 pl-14">
                    <button
                      type="button"
                      onClick={() =>
                        alterarGrupo(g.id, {
                          linhas: [
                            ...g.linhas,
                            novaLinha(),
                          ],
                        })
                      }
                      className="focus-ring inline-flex items-center gap-1 rounded text-xs text-brand-600 hover:underline dark:text-brand-400"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      subcategoria
                    </button>
                  </td>
                </tr>,
              ];
            })}
          </tbody>
          <tfoot className="border-t-2 border-ink-200 bg-ink-50/70 dark:border-ink-700 dark:bg-ink-800/40">
            <tr className="font-semibold text-ink-900 dark:text-ink-50">
              <td className="px-3 py-2">TOTAL</td>
              <td />
              <td className="px-3 py-2 text-right tabular-nums">{formatarMoeda(totalMensal)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{formatarMoeda(totalMensal * meses)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      {/*
        O total do plano contra o valor do ajuste.

        Fica **colado no rodapé da tabela**, onde o número que diverge acabou de
        ser lido — e não no topo da tela, que a pessoa já passou. Aparece
        enquanto se digita, porque o erro que ele pega é o de confundir a coluna
        mensal com a anual: descobri-lo só ao salvar faria digitar trinta
        rubricas para levar o aviso no fim.

        Some quando o plano fecha. Aviso que fica na tela mesmo quando está tudo
        certo deixa de ser lido — e este precisa ser lido na única vez que
        aparecer.
      */}
      {conferencia.situacao !== 'CONFERE' && conferencia.situacao !== 'SEM_PLANO' && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong className="font-semibold">
              O plano não fecha com o valor do ajuste.
            </strong>{' '}
            Somando todos os exercícios, o plano dá{' '}
            <strong className="font-semibold">{formatarMoeda(conferencia.totalPlano)}</strong> e o
            ajuste vale{' '}
            <strong className="font-semibold">{formatarMoeda(conferencia.valorAjuste)}</strong> —{' '}
            {conferencia.diferenca > 0
              ? `${formatarMoeda(conferencia.diferenca)} a mais.`
              : `faltam ${formatarMoeda(Math.abs(conferencia.diferenca))}.`}
            <span className="mt-1 block text-amber-800/80 dark:text-amber-300/80">
              Dá para salvar assim — o plano costuma ser montado em etapas. A conferência só
              impede marcar o ajuste como <strong>Enviado</strong> e transmitir a prestação.
            </span>
          </span>
        </div>
      )}

      {/* Fecha por arredondamento: o mensal com centavos não multiplica exato. */}
      {conferencia.situacao === 'CONFERE' && conferencia.diferenca !== 0 && (
        <p className="text-xs text-ink-500 dark:text-ink-400">
          O plano soma {formatarMoeda(conferencia.totalPlano)} e o ajuste vale{' '}
          {formatarMoeda(conferencia.valorAjuste)} — diferença de{' '}
          {formatarMoeda(Math.abs(conferencia.diferenca))}, aceita como arredondamento dos valores
          mensais.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() =>
            setGrupos((gs) => [
              ...gs,
              {
                id: novoId(),
                categoria: '',
                linhas: [novaLinha()],
              },
            ])
          }
        >
          <Plus className="h-4 w-4" />
          Acrescentar categoria
        </Button>

        <Button onClick={salvar} disabled={salvando}>
          {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
          {salvando ? 'Salvando...' : 'Salvar plano'}
        </Button>
      </div>

      <p className="text-xs text-ink-400">
        As categorias e subcategorias são <strong>suas</strong> — o modelo que abre é apenas o
        arranjo mais comum. Renomeie, acrescente e remova o que precisar; o que o Tribunal
        padroniza é a <strong>Categoria de Despesa AUDESP</strong> da coluna ao lado, não o nome da
        rubrica. Quando um item tem mais de uma classificação (por exemplo, <em>Benefícios</em> =
        vale-alimentação + vale-transporte), use o <strong>+</strong> da linha para acrescentar a
        outra, com o valor dela. <strong>A ordem também é sua</strong>: use as setas para organizar o quadro como no
        plano de trabalho, e é assim que ele volta nas próximas vezes.
      </p>

      <p className="text-xs text-ink-400">
        Salvar <strong>substitui</strong> o plano do exercício. É um documento, não uma lista que
        cresce: mesclar deixaria rubricas de uma versão anterior penduradas sem que ninguém
        percebesse.
      </p>
    </div>
  );
}

/**
 * Seta de reordenar.
 *
 * **Setas, e não arrastar.** A ordem aqui vai para o banco e é a que o usuário
 * vai reconhecer no documento impresso; arrastar é gesto que se dispara sem
 * querer — e é o mesmo motivo pelo qual a Agenda recusa arrastar o que não pode
 * mover. Setas também funcionam com teclado, o que arrastar não dá de graça.
 *
 * Desabilitada no extremo em vez de escondida: botão que some faz a coluna
 * mudar de largura a cada linha, e o olho persegue o movimento.
 */
function Seta({
  titulo,
  desabilitada,
  onClick,
  children,
}: {
  titulo: string;
  desabilitada: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={titulo}
      aria-label={titulo}
      disabled={desabilitada}
      onClick={onClick}
      className="focus-ring rounded-lg p-1 text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-600 disabled:cursor-default disabled:opacity-25 disabled:hover:bg-transparent dark:hover:bg-ink-700 dark:hover:text-ink-200"
    >
      {children}
    </button>
  );
}
