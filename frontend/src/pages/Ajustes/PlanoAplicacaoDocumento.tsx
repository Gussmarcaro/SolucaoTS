import { Fragment, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, Printer } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { dataBr, formatarMoeda } from '@/lib/masks';
import { CATEGORIA_DESPESA } from '@/lib/dominiosFaseV';
import { extrairMensagemErro } from '@/services/http';
import { buscarAjuste } from '@/services/ajustes.service';
import { listarPlano } from '@/services/ajusteCsv.service';
import { TIPO_AJUSTE_LABEL, type Ajuste } from '@/types/ajuste';
import type { PlanoItem } from '@/types/ajusteCsv';
import { conferirTotalDoPlano } from '@/types/totalDoPlano';

/**
 * Plano de Aplicação dos Recursos (plano financeiro): o documento.
 *
 * É o que a entidade gera no começo da parceria e a cada aditamento, e
 * encaminha à prefeitura para validação. A prefeitura cadastra o plano no
 * Audesp, então o papel tem de trazer o que aquela tela pede, na mesma forma:
 * rubrica, Categoria de Despesa AUDESP e valor por competência.
 *
 * **Lê o mesmo plano gravado que a conferência lê** (`/plano-aplicacao`), sem
 * consulta própria. Um total calculado aqui por outro caminho poderia diferir
 * do que o sistema confere contra o valor do ajuste, e a prefeitura aprovaria
 * um número que não é o do sistema.
 *
 * **Paisagem.** São até doze competências por exercício, mais rubrica,
 * classificação e total: em retrato os valores não cabem com o tamanho de
 * letra que se consegue ler. O `@page` vale só enquanto esta página está
 * montada.
 *
 * Como os demais documentos, **sem tema escuro**: é a folha de papel na tela.
 */

const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

const ROTULO_CATEGORIA = new Map(CATEGORIA_DESPESA.map((o) => [Number(o.value), o.label]));

interface Linha {
  numero: string;
  subcategoria: string;
  classificacao: number | null;
  /** Valor por mês (1–12) no exercício. */
  meses: Map<number, number>;
  total: number;
}

interface Grupo {
  numero: string;
  categoria: string;
  linhas: Linha[];
  meses: Map<number, number>;
  total: number;
}

interface Exercicio {
  ano: number;
  meses: number[];
  grupos: Grupo[];
  porMes: Map<number, number>;
  total: number;
}

const r2 = (v: number) => Math.round(v * 100) / 100;

function somar(m: Map<number, number>, mes: number, v: number) {
  m.set(mes, r2((m.get(mes) ?? 0) + v));
}

/**
 * Agrupa por exercício → categoria → subcategoria + classificação, **na ordem
 * em que o servidor devolve** — que é a ordem do plano de trabalho (`ordem`).
 * Reordenar aqui faria o papel contradizer a tela em que foi digitado.
 */
function montar(itens: PlanoItem[]): Exercicio[] {
  const porAno = new Map<number, PlanoItem[]>();
  for (const i of itens) porAno.set(i.ano, [...(porAno.get(i.ano) ?? []), i]);

  return [...porAno.keys()]
    .sort((a, b) => a - b)
    .map((ano) => {
      const doAno = porAno.get(ano)!;
      const grupos: Grupo[] = [];
      const porMes = new Map<number, number>();

      for (const i of doAno) {
        let g = grupos.find((x) => x.categoria === i.categoria);
        if (!g) {
          g = { numero: String(grupos.length + 1), categoria: i.categoria, linhas: [], meses: new Map(), total: 0 };
          grupos.push(g);
        }
        let l = g.linhas.find(
          (x) => x.subcategoria === i.subcategoria && x.classificacao === i.categoriaDespesaTipo,
        );
        if (!l) {
          // Mesma subcategoria com outra classificação repete o número do item,
          // como na tela de digitação (1.2 vale-alimentação, 1.2 vale-transporte).
          const irma = g.linhas.find((x) => x.subcategoria === i.subcategoria);
          const n = irma
            ? irma.numero
            : `${g.numero}.${new Set(g.linhas.map((x) => x.subcategoria)).size + 1}`;
          l = { numero: n, subcategoria: i.subcategoria, classificacao: i.categoriaDespesaTipo, meses: new Map(), total: 0 };
          g.linhas.push(l);
        }
        somar(l.meses, i.mes, i.valor);
        somar(g.meses, i.mes, i.valor);
        somar(porMes, i.mes, i.valor);
        l.total = r2(l.total + i.valor);
        g.total = r2(g.total + i.valor);
      }

      const meses = [...porMes.keys()].sort((a, b) => a - b);
      const total = r2(grupos.reduce((s, g) => s + g.total, 0));
      return { ano, meses, grupos, porMes, total };
    });
}

const valor = (v: number | undefined) => (v ? formatarMoeda(v).replace('R$', '').trim() : '—');

export function PlanoAplicacaoDocumento() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [ajuste, setAjuste] = useState<Ajuste | null>(null);
  const [itens, setItens] = useState<PlanoItem[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    Promise.all([buscarAjuste(id), listarPlano(id)])
      .then(([a, p]) => {
        if (!vivo) return;
        setAjuste(a);
        setItens(p);
      })
      .catch((e) => vivo && setErro(extrairMensagemErro(e, 'Não foi possível montar o documento.')));
    return () => {
      vivo = false;
    };
  }, [id]);

  const exercicios = useMemo(() => montar(itens ?? []), [itens]);

  if (erro) return <p className="text-sm font-medium text-red-500">{erro}</p>;
  if (!ajuste || !itens)
    return (
      <div className="flex h-40 items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-brand-500" />
      </div>
    );

  const totalGeral = r2(exercicios.reduce((s, e) => s + e.total, 0));
  const valorAjuste = ajuste.valorGlobalEfetivo ?? ajuste.valorGlobal;
  const conferencia = conferirTotalDoPlano(totalGeral, valorAjuste);
  const aditivado = valorAjuste !== ajuste.valorGlobal;

  return (
    <div className="mx-auto max-w-[80rem]">
      <style>{'@media print { @page { size: A4 landscape; margin: 10mm; } }'}</style>

      <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
        <Button variant="secondary" onClick={() => navigate(`/cadastro/ajustes/${id}`)}>
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </Button>
        <div className="flex items-center gap-3">
          <span className="text-xs text-ink-500">
            Na janela de impressão, escolha <strong>Salvar como PDF</strong>.
          </span>
          <Button onClick={() => window.print()} disabled={itens.length === 0}>
            <Printer className="h-4 w-4" />
            Imprimir / PDF
          </Button>
        </div>
      </div>

      <article className="rounded-2xl bg-white px-8 py-8 text-ink-900 shadow-card ring-1 ring-ink-200 print:rounded-none print:p-0 print:shadow-none print:ring-0">
        <header className="border-b-[3px] border-double border-ink-900 pb-3 text-center">
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-ink-500">
            {ajuste.orgaoNome ?? 'Repasses ao Terceiro Setor'}
          </p>
          <h1 className="mt-2 text-xl font-bold uppercase tracking-[0.06em]">
            Plano de Aplicação dos Recursos
          </h1>
          <p className="mt-1 text-[11px] text-ink-500">Plano financeiro por competência</p>
        </header>

        <dl className="mt-4 grid grid-cols-[auto_1fr_auto_1fr] gap-x-4 gap-y-1 text-[11px] leading-snug">
          <Campo rotulo="Ajuste">
            <span className="font-mono font-semibold">{ajuste.codigoAjuste}</span>
            {ajuste.numero && <> · nº {ajuste.numero}</>} ·{' '}
            {TIPO_AJUSTE_LABEL[ajuste.tipoAjuste] ?? ajuste.tipoAjuste}
          </Campo>
          <Campo rotulo="Entidade">{ajuste.entidadeNome}</Campo>
          <Campo rotulo="Assinatura">{dataBr(ajuste.dataAssinatura)}</Campo>
          <Campo rotulo="Vigência">
            {ajuste.vigenciaInicial && ajuste.vigenciaFinal
              ? `${dataBr(ajuste.vigenciaInicial)} a ${dataBr(ajuste.vigenciaFinal)}`
              : '—'}
          </Campo>
          <Campo rotulo="Valor do ajuste">
            <span className="font-semibold">{formatarMoeda(valorAjuste)}</span>
            {aditivado && (
              <span className="text-ink-500"> (original {formatarMoeda(ajuste.valorGlobal)}, com aditivos)</span>
            )}
          </Campo>
          <Campo rotulo="Competências">
            {ajuste.competenciaInicial && ajuste.competenciaFinal
              ? `${mesAno(ajuste.competenciaInicial)} a ${mesAno(ajuste.competenciaFinal)} (fixadas pelo concedente)`
              : exercicios.length
                ? `${MESES_CURTOS[exercicios[0].meses[0] - 1]}/${exercicios[0].ano} a ${
                    MESES_CURTOS[exercicios.at(-1)!.meses.at(-1)! - 1]
                  }/${exercicios.at(-1)!.ano}`
                : '—'}
          </Campo>
          <div className="col-span-4 mt-1 flex gap-2">
            <dt className="shrink-0 font-semibold uppercase tracking-wide text-ink-500">Objeto</dt>
            <dd className="text-ink-800">{ajuste.objeto}</dd>
          </div>
        </dl>

        {exercicios.length === 0 ? (
          <p className="mt-8 text-center text-sm text-ink-500">
            O Plano de Aplicação deste ajuste ainda não foi cadastrado.
          </p>
        ) : (
          exercicios.map((ex) => (
            <section key={ex.ano} className="mt-6">
              <h2 className="mb-1.5 text-[12px] font-bold uppercase tracking-wide">Exercício {ex.ano}</h2>
              <table className="w-full border-collapse text-[9px] leading-tight tabular-nums">
                <thead>
                  <tr className="border-y border-ink-900 bg-ink-50 text-left align-bottom uppercase">
                    <th className="px-1 py-1.5 font-semibold">Item</th>
                    <th className="px-1 py-1.5 font-semibold">Rubrica</th>
                    <th className="px-1 py-1.5 font-semibold">Categoria de despesa AUDESP</th>
                    {ex.meses.map((m) => (
                      <th key={m} className="px-1 py-1.5 text-right font-semibold">
                        {MESES_CURTOS[m - 1]}
                      </th>
                    ))}
                    <th className="px-1 py-1.5 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {ex.grupos.map((g) => (
                    <Fragment key={g.numero}>
                      <tr className="border-b border-ink-300 bg-ink-100/70 font-semibold print:break-inside-avoid">
                        <td className="px-1 py-1">{g.numero}</td>
                        <td className="px-1 py-1 uppercase" colSpan={2}>
                          {g.categoria}
                        </td>
                        {ex.meses.map((m) => (
                          <td key={m} className="px-1 py-1 text-right">
                            {valor(g.meses.get(m))}
                          </td>
                        ))}
                        <td className="px-1 py-1 text-right">{valor(g.total)}</td>
                      </tr>
                      {g.linhas.map((l, i) => (
                        <tr key={`${l.numero}:${l.classificacao}:${i}`} className="border-b border-ink-200 align-top print:break-inside-avoid">
                          <td className="px-1 py-1 text-ink-600">{l.numero}</td>
                          <td className="px-1 py-1">{l.subcategoria}</td>
                          <td className="max-w-[14rem] px-1 py-1 text-ink-600">
                            {l.classificacao == null ? (
                              <span className="italic text-ink-400">não informada</span>
                            ) : (
                              <>
                                <span className="font-semibold">{l.classificacao}</span> —{' '}
                                {ROTULO_CATEGORIA.get(l.classificacao) ?? 'código fora da tabela'}
                              </>
                            )}
                          </td>
                          {ex.meses.map((m) => (
                            <td key={m} className="px-1 py-1 text-right">
                              {valor(l.meses.get(m))}
                            </td>
                          ))}
                          <td className="px-1 py-1 text-right font-semibold">{valor(l.total)}</td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-y-2 border-ink-900 font-bold">
                    <td className="px-1 py-1.5" colSpan={3}>
                      Total do exercício {ex.ano}
                    </td>
                    {ex.meses.map((m) => (
                      <td key={m} className="px-1 py-1.5 text-right">
                        {valor(ex.porMes.get(m))}
                      </td>
                    ))}
                    <td className="px-1 py-1.5 text-right">{valor(ex.total)}</td>
                  </tr>
                </tfoot>
              </table>
            </section>
          ))
        )}

        {exercicios.length > 0 && (
          <dl className="ml-auto mt-6 w-full max-w-md space-y-1 text-[11px] print:break-inside-avoid">
            {exercicios.length > 1 &&
              exercicios.map((e) => (
                <Linha2 key={e.ano} rotulo={`Exercício ${e.ano}`} valor={formatarMoeda(e.total)} />
              ))}
            <Linha2 rotulo="Total do plano" valor={formatarMoeda(totalGeral)} forte />
            <Linha2 rotulo="Valor do ajuste" valor={formatarMoeda(valorAjuste)} />
            <p className="pt-1 text-right text-[10px] text-ink-500">
              {conferencia.situacao === 'CONFERE'
                ? conferencia.diferenca === 0
                  ? 'O plano fecha com o valor do ajuste.'
                  : `Diferença de ${formatarMoeda(Math.abs(conferencia.diferenca))} por arredondamento dos valores mensais.`
                : conferencia.diferenca > 0
                  ? `Atenção: o plano excede o valor do ajuste em ${formatarMoeda(conferencia.diferenca)}.`
                  : `Atenção: faltam ${formatarMoeda(Math.abs(conferencia.diferenca))} para o plano fechar com o valor do ajuste.`}
            </p>
          </dl>
        )}

        {/* Quem apresenta e quem valida — os nomes ficam em branco porque
            são os de quem assina na data, não os do cadastro. */}
        <div className="mt-14 grid grid-cols-2 gap-16 text-center text-[10.5px] print:break-inside-avoid">
          <div>
            <div className="mx-auto w-72 border-t border-ink-900 pt-1">Responsável pela entidade</div>
            <p className="text-ink-500">{ajuste.entidadeNome}</p>
          </div>
          <div>
            <div className="mx-auto w-72 border-t border-ink-900 pt-1">Gestor do ajuste — órgão concessor</div>
            <p className="text-ink-500">{ajuste.orgaoNome ?? ''}</p>
          </div>
        </div>

        <p className="mt-8 text-right text-[9px] text-ink-400">Emitido em {dataBr(hojeIso())}</p>
      </article>
    </div>
  );
}

function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="font-semibold uppercase tracking-wide text-ink-500">{rotulo}</dt>
      <dd className="text-ink-800">{children}</dd>
    </>
  );
}

function Linha2({ rotulo, valor, forte }: { rotulo: string; valor: string; forte?: boolean }) {
  return (
    <div className={`flex justify-between border-b border-ink-200 py-0.5 ${forte ? 'font-bold' : ''}`}>
      <dt>{rotulo}</dt>
      <dd className="tabular-nums">{valor}</dd>
    </div>
  );
}

function mesAno(aaaaMm: string): string {
  const [a, m] = aaaaMm.split('-');
  return `${MESES_CURTOS[Number(m) - 1] ?? m}/${a}`;
}

function hojeIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
