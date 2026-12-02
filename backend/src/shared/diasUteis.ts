/**
 * Contagem de dias úteis, com os feriados que valem para o TCESP.
 *
 * **Quais feriados entram.** Os nacionais (Lei 662/1949 e alterações, com o
 * 20 de novembro desde a Lei 14.759/2023), a Sexta-feira Santa e o 9 de julho,
 * feriado do Estado de São Paulo (Lei estadual 9.497/1997) — o Tribunal é
 * estadual e fecha nesses dias.
 *
 * **Quais ficam de fora, de propósito.** Carnaval e Corpus Christi são ponto
 * facultativo: o TCESP decide a cada ano se tem expediente. Feriados
 * municipais dependem da cidade do órgão. Contá-los empurraria o vencimento
 * para frente sem certeza — o sistema diria "ainda há tempo" quando talvez
 * não haja. A direção do erro que se aceita é a de avisar cedo, nunca tarde:
 * sem esses dias, o prazo calculado é igual ou **anterior** ao real.
 */

const FIM_DE_SEMANA = new Set([0, 6]); // domingo e sábado

/** Fixos: mês-dia. */
const FIXOS = new Set([
  '01-01', // Confraternização Universal
  '04-21', // Tiradentes
  '05-01', // Dia do Trabalho
  '07-09', // Revolução Constitucionalista (SP)
  '09-07', // Independência
  '10-12', // Nossa Senhora Aparecida
  '11-02', // Finados
  '11-15', // Proclamação da República
  '11-20', // Dia Nacional de Zumbi e da Consciência Negra
  '12-25', // Natal
]);

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano). */
export function pascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(ano, mes - 1, dia));
}

const sextasSantas = new Map<number, string>();
function sextaSanta(ano: number): string {
  let s = sextasSantas.get(ano);
  if (!s) {
    const p = pascoa(ano);
    p.setUTCDate(p.getUTCDate() - 2);
    s = p.toISOString().slice(0, 10);
    sextasSantas.set(ano, s);
  }
  return s;
}

export function ehFeriado(data: Date): boolean {
  const iso = data.toISOString().slice(0, 10);
  return FIXOS.has(iso.slice(5)) || iso === sextaSanta(data.getUTCFullYear());
}

export function ehDiaUtil(data: Date): boolean {
  return !FIM_DE_SEMANA.has(data.getUTCDay()) && !ehFeriado(data);
}

/** `data` + `dias` dias úteis, contando a partir do dia seguinte. */
export function somarDiasUteis(data: Date, dias: number): Date {
  const d = new Date(data.getTime());
  let restantes = dias;
  while (restantes > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (ehDiaUtil(d)) restantes -= 1;
  }
  return d;
}

/** Dias corridos de hoje até `data`. Negativo quando já passou. */
export function diasAte(data: Date, hoje = new Date()): number {
  const umDia = 24 * 60 * 60 * 1000;
  const zerar = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return Math.round((zerar(data) - zerar(hoje)) / umDia);
}
