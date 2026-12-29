/** Período da prestação de contas ao concedente (em geral um mês). */
export type SituacaoPeriodo = 'ABERTO' | 'FECHADO';

export interface PeriodoPrestacao {
  id: string;
  ajusteId: string;
  /** `YYYY-MM-DD`. */
  inicio: string;
  fim: string;
  situacao: SituacaoPeriodo;
  observacao: string | null;
  fechadoEm: string | null;
  fechadoPor: string | null;
}

export interface ListaPeriodos {
  periodos: PeriodoPrestacao[];
  /** O próximo período a oferecer: dia seguinte ao último, até o fim do mês. */
  sugestao: { inicio: string; fim: string };
}
