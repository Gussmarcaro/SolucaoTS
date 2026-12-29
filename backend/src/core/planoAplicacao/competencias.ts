/**
 * Quais meses de um exercício o plano de aplicação cobre.
 *
 * O plano digitado informa **um valor mensal por rubrica** e o sistema o expande
 * nas competências do ano. Até aqui a expansão era sempre `1..12`, e o anual era
 * sempre `mensal × 12` — o que está errado no caso mais comum de todos: o ajuste
 * assinado no meio do ano.
 *
 * Um convênio com vigência de 01/06/2026 a 31/05/2027 tem **sete** competências
 * em 2026 e **cinco** em 2027. Gravando doze em cada, o plano declara mais que o
 * pactuado, o total do exercício não bate com o valor global do ajuste, e a
 * conferência "execução × plano" compara a despesa real contra um teto que não
 * existe.
 *
 * Função pura para poder ser conferida sem banco: o número de meses multiplica
 * dinheiro, e errá-lo não quebra tela nenhuma.
 *
 * **O dia do início também conta.** Um convênio de 29/01/2026 a 28/01/2027
 * encosta em treze meses do calendário, mas dura doze: três dias de janeiro de
 * 2026 numa ponta, vinte e oito de janeiro de 2027 na outra. Contando mês a
 * mês, o valor mensal era replicado em treze competências e o total do plano
 * estourava o valor global — que é pendência que impede a prestação. Quem
 * decide se a ponta tem competência própria é `janelaEfetiva`, a mesma regra
 * que gera os períodos do Plano de Metas.
 */

import { janelaEfetiva, type DiaRef } from '@/core/vigencia/mesesEfetivos';

export interface JanelaDoExercicio {
  /** Primeiro e último mês (1-12) que o plano deve cobrir naquele ano. */
  primeiro: number;
  ultimo: number;
  /** Quantos meses — o multiplicador do anual. */
  meses: number;
  /**
   * `true` quando a vigência recorta o ano (não são os 12 meses cheios).
   *
   * A tela usa isto para dizer *por que* o anual não é doze vezes o mensal —
   * um multiplicador diferente do esperado, sem explicação, parece defeito.
   */
  parcial: boolean;
}

/**
 * Ano, mês e dia de 'YYYY-MM-DD', sem passar por `Date` (que desloca fuso).
 *
 * O dia passou a ser lido: é ele que diz se a ponta da vigência ocupa o mês ou
 * apenas encosta nele.
 */
function diaRef(iso: string): DiaRef | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return null;
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  return { ano: Number(m[1]), mes, dia };
}

/**
 * A janela do exercício, recortada pela vigência do ajuste.
 *
 * **Sem vigência cadastrada, o ano é cheio.** Ajuste antigo pode não ter as
 * datas, e recusar o plano por causa disso trancaria quem hoje consegue
 * salvar — a regra nova não pode punir o cadastro que existia antes dela.
 *
 * Devolve `null` quando a vigência existe e **não alcança** o exercício: não é
 * um plano menor, é um plano de um ano em que a parceria não vigora.
 */
export function janelaDoExercicio(
  ano: number,
  vigenciaInicial: string | null | undefined,
  vigenciaFinal: string | null | undefined,
): JanelaDoExercicio | null {
  const cheio: JanelaDoExercicio = { primeiro: 1, ultimo: 12, meses: 12, parcial: false };

  const de = vigenciaInicial ? diaRef(vigenciaInicial) : null;
  const ate = vigenciaFinal ? diaRef(vigenciaFinal) : null;
  if (!de || !ate) return cheio;

  // Vigência invertida não é janela menor, é cadastro incompleto — e o ano
  // cheio é o que o plano já fazia antes de existir esta regra.
  const invertida =
    ate.ano < de.ano || (ate.ano === de.ano && (ate.mes < de.mes || (ate.mes === de.mes && ate.dia < de.dia)));
  if (invertida) return cheio;

  // Os meses que a vigência de fato ocupa: a ponta que só encosta em poucos
  // dias do mês não ganha competência própria.
  const { de: ini, ate: fim } = janelaEfetiva(de, ate);

  // A vigência inteira passa ao largo do exercício.
  if (ano < ini.ano || ano > fim.ano) return null;

  const primeiro = ano === ini.ano ? ini.mes : 1;
  const ultimo = ano === fim.ano ? fim.mes : 12;
  if (primeiro > ultimo) return null;

  const meses = ultimo - primeiro + 1;
  return { primeiro, ultimo, meses, parcial: meses < 12 };
}

/**
 * As competências do plano fixadas pelo concedente, quando não seguem a vigência.
 *
 * A regra da vigência (`janelaEfetiva`) é a do TCESP, e continua valendo por
 * padrão. Mas há concedente que fixa o plano no ano civil: Catanduva celebra em
 * 12/12/2026 e fixa cronograma e execução de **jan/2027 a dez/2027**. Nesse
 * caso a vigência continua sendo a do termo (é ela que vai ao Audesp), e o
 * plano passa a ser lido destas duas competências.
 *
 * Devolve datas que **cobrem os meses inteiros** — 01/01/2027 a 31/12/2027 —,
 * porque a regra da ponta (o dia decide se o mês entra) então não tem o que
 * decidir: o resto do cálculo não precisa saber que houve substituição.
 */
export function vigenciaDoPlano(a: {
  vigenciaInicial: string | null;
  vigenciaFinal: string | null;
  competenciaInicial?: string | null;
  competenciaFinal?: string | null;
}): { inicial: string | null; final: string | null } {
  const comp = /^(\d{4})-(\d{2})$/;
  const ci = a.competenciaInicial && comp.exec(a.competenciaInicial);
  const cf = a.competenciaFinal && comp.exec(a.competenciaFinal);
  if (!ci || !cf) return { inicial: a.vigenciaInicial, final: a.vigenciaFinal };
  const ultimo = new Date(Date.UTC(Number(cf[1]), Number(cf[2]), 0)).getUTCDate();
  return { inicial: `${ci[1]}-${ci[2]}-01`, final: `${cf[1]}-${cf[2]}-${String(ultimo).padStart(2, '0')}` };
}

/**
 * De quais exercícios vem a execução que se compara com o plano de um ano.
 *
 * Sem competências fixadas, é o próprio ano. Com elas, o que a vigência tem
 * **antes** da primeira competência conta no primeiro ano do plano, e o que
 * tem **depois** da última conta no último — é a decisão de Catanduva: a
 * despesa de 14/12/2026 entra em jan/2027, porque não há plano em 2026.
 */
export function exerciciosDaExecucao(
  ano: number,
  a: {
    vigenciaInicial: string | null;
    vigenciaFinal: string | null;
    competenciaInicial?: string | null;
    competenciaFinal?: string | null;
  },
): number[] {
  const ci = a.competenciaInicial ? Number(a.competenciaInicial.slice(0, 4)) : null;
  const cf = a.competenciaFinal ? Number(a.competenciaFinal.slice(0, 4)) : null;
  if (!ci || !cf) return [ano];
  const anos = new Set([ano]);
  const vi = a.vigenciaInicial ? Number(a.vigenciaInicial.slice(0, 4)) : null;
  const vf = a.vigenciaFinal ? Number(a.vigenciaFinal.slice(0, 4)) : null;
  if (ano === ci && vi && vi < ci) for (let y = vi; y < ci; y++) anos.add(y);
  if (ano === cf && vf && vf > cf) for (let y = cf + 1; y <= vf; y++) anos.add(y);
  return [...anos].sort();
}
