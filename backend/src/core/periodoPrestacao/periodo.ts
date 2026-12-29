/**
 * Período da prestação de contas **ao concedente** — em geral um mês.
 *
 * Não é a prestação anual do Audesp (`PrestacaoContas`). É o recorte em que a
 * entidade presta contas à prefeitura mês a mês (14/12/2026 a 31/12/2026, depois
 * 01/01/2027 a 31/01/2027…), e de onde saem o RP e a relação das despesas
 * contabilizadas, pagas e a pagar. A anual continua somando o exercício inteiro.
 *
 * Funções puras, conferidas sem banco (`tests/periodoPrestacao.test.ts`).
 */

import { BusinessError } from '@/shared/errors';

export type SituacaoPeriodo = 'ABERTO' | 'FECHADO';

export interface PeriodoPrestacao {
  id: string;
  ajusteId: string;
  /** `YYYY-MM-DD`, inclusivo. */
  inicio: string;
  /** `YYYY-MM-DD`, inclusivo. */
  fim: string;
  situacao: SituacaoPeriodo;
  observacao: string | null;
  fechadoEm: string | null;
  fechadoPor: string | null;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Último dia do mês de uma data ISO, sem passar por fuso. */
export function fimDoMes(iso: string): string {
  const [a, m] = iso.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${iso.slice(0, 7)}-${String(ultimo).padStart(2, '0')}`;
}

/** O dia seguinte a uma data ISO. */
export function diaSeguinte(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10);
}

/**
 * Confere um período contra os demais do mesmo ajuste.
 *
 * **Sobreposição é recusada**, não tolerada: um dia em dois períodos teria a
 * mesma despesa em dois RPs, e as duas prestações somariam mais do que foi
 * gasto — o erro que ninguém percebe olhando um relatório de cada vez.
 *
 * Buraco entre períodos **não** é recusado: o primeiro mês pode começar no
 * meio (14/12), e o concedente pode pular um mês sem movimento. O que se
 * prestou é o que está nos períodos; o resto aparece como não prestado.
 */
export function validarPeriodo(
  p: { id?: string; inicio: string; fim: string },
  outros: Pick<PeriodoPrestacao, 'id' | 'inicio' | 'fim'>[],
): void {
  if (!ISO.test(p.inicio) || !ISO.test(p.fim))
    throw new BusinessError('Informe o início e o fim do período no formato AAAA-MM-DD.');
  if (p.fim < p.inicio) throw new BusinessError('O fim do período é anterior ao início.');

  // Um ano e um dia de folga: período maior que isso não é prestação mensal
  // nem trimestral, é digitação errada no ano.
  const dias = (Date.parse(p.fim) - Date.parse(p.inicio)) / 86_400_000;
  if (dias > 366) throw new BusinessError('O período passa de um ano. Confira as datas.');

  const choque = outros.find((o) => o.id !== p.id && o.inicio <= p.fim && o.fim >= p.inicio);
  if (choque)
    throw new BusinessError(
      `O período se sobrepõe ao de ${br(choque.inicio)} a ${br(choque.fim)}. ` +
        'Um dia em dois períodos poria a mesma despesa em duas prestações.',
    );
}

/**
 * O próximo período a sugerir: do dia seguinte ao último até o fim daquele mês.
 *
 * O primeiro começa na vigência (ou no início do mês corrente, sem vigência) —
 * é o caso do 14/12/2026 a 31/12/2026. Daí em diante, mês cheio, que é o usual.
 */
export function sugerirProximo(
  existentes: Pick<PeriodoPrestacao, 'fim'>[],
  vigenciaInicial: string | null,
  hoje: string,
): { inicio: string; fim: string } {
  const ultimoFim = existentes.map((p) => p.fim).sort().at(-1);
  const inicio = ultimoFim
    ? diaSeguinte(ultimoFim)
    : vigenciaInicial && ISO.test(vigenciaInicial)
      ? vigenciaInicial
      : `${hoje.slice(0, 7)}-01`;
  return { inicio, fim: fimDoMes(inicio) };
}

/** O período fechado que contém a data, se houver. */
export function fechadoQueContem<T extends Pick<PeriodoPrestacao, 'inicio' | 'fim' | 'situacao'>>(
  periodos: T[],
  data: string,
): T | null {
  return periodos.find((p) => p.situacao === 'FECHADO' && p.inicio <= data && p.fim >= data) ?? null;
}

export const br = (iso: string) => iso.split('-').reverse().join('/');
