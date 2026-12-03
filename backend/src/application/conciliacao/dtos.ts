import type { TipoLancamentoExtrato } from '@/infrastructure/parsers/parseOfx';
import type { TipoLancamentoGrupo } from '@/core/conciliacao/grupo';

/** Uma linha do extrato, como a tela a recebe. */
export interface LinhaExtrato {
  id: string;
  banco: number | null;
  agencia: string | null;
  conta: string | null;
  fitId: string;
  data: string;
  valor: number;
  tipo: TipoLancamentoExtrato;
  descricao: string;
  /** O par de conciliação (grupo N:N) a que a linha pertence, com o número "P7". */
  grupo: { id: string; numero: number } | null;
  conciliadoEm: string | null;
  ignorado: boolean;
  observacao: string | null;
  /**
   * O lançamento que o sistema propõe, quando há um só compatível.
   *
   * Calculado na consulta, nunca gravado: os lançamentos mudam, e uma sugestão
   * guardada apontaria para um pagamento que já foi corrigido ou excluído.
   */
  sugestao: { id: string; tipo: TipoLancamentoGrupo; descricao: string; valor: number; data: string } | null;
  /**
   * O histórico parece aplicação ou resgate automático ("BB RENDE FÁCIL").
   * Só destaca a linha e oferece o atalho "Lançar como transferência" — nada
   * é lançado sozinho.
   */
  pareceTransferencia: boolean;
}

export interface ResultadoImportacaoOfx {
  banco: number | null;
  agencia: string | null;
  conta: string | null;
  periodo: { inicial: string | null; final: string | null };
  lidas: number;
  novas: number;
  /** Já existiam pelo FITID — reimportação do mesmo período. */
  repetidas: number;
  erros: string[];
}

/**
 * Compatibilidade com a tela de antes do grupo: `pagamentoId`/`receitaId`
 * viram um grupo 1:1; sem eles, a chamada ignora, reabre ou desfaz.
 */
export interface ConciliarDTO {
  pagamentoId?: string | null;
  receitaId?: string | null;
  ignorado?: boolean;
  observacao?: string | null;
}

/** Um par de conciliação de muitos para muitos. */
export interface CriarGrupoDTO {
  extratoIds?: string[];
  pagamentoIds?: string[];
  receitaIds?: string[];
  /** O lado de saída de transferências (débito no extrato da conta de origem). */
  transferenciaSaidaIds?: string[];
  /** O lado de entrada (crédito no extrato da conta de destino). */
  transferenciaEntradaIds?: string[];
  observacao?: string | null;
}

/**
 * "Lançar como transferência": cria a transferência a partir das linhas do
 * extrato e já concilia cada uma com ela. Débito sai da conta do extrato para
 * a contrapartida; crédito faz o caminho inverso.
 */
export interface LancarTransferenciasDTO {
  extratoIds?: string[];
  /** A outra ponta: a aplicação, quando o extrato é da corrente. */
  contrapartidaContaId?: string;
  /** A conta do extrato, quando os dígitos sozinhos não a identificam. */
  contaExtratoId?: string;
}

/** Um lançamento do sistema na coluna da esquerda, conciliado ou não. */
export interface LancamentoConciliacao {
  id: string;
  tipo: TipoLancamentoGrupo;
  descricao: string;
  /** Sempre positivo; o tipo dá o sentido. */
  valor: number;
  data: string;
  grupo: { id: string; numero: number } | null;
}

/**
 * Um lançamento do sistema que ainda não apareceu no extrato.
 *
 * É o **outro lado** da conciliação. A tela nasceu olhando só do banco para
 * dentro — "esta linha do extrato tem par?" —, e essa pergunta só existe depois
 * de importar o OFX: antes disso a aba ficava vazia dizendo "nenhum extrato
 * importado", como se não houvesse nada a conciliar.
 *
 * Mas há, e é o que o operador quer ver primeiro: o que ele lançou e o banco
 * ainda não confirmou. Um pagamento que nunca aparece no extrato é ou um
 * lançamento que não aconteceu, ou um débito que não saiu — as duas coisas que
 * a conciliação existe para descobrir.
 */
export interface LancamentoPendente {
  id: string;
  tipo: 'PAGAMENTO' | 'RECEITA';
  descricao: string;
  valor: number;
  data: string;
}

/**
 * Uma conta presente no extrato já importado, com quantas linhas tem.
 *
 * A tela usa isto só para **explicar lista vazia**: dentro de um ajuste as
 * linhas são recortadas pelas contas dele, e um extrato de outra conta some
 * por inteiro. Sem esta resposta, a tela diria "extrato ainda não importado"
 * sobre um arquivo que foi importado com sucesso minutos antes — e mandaria o
 * usuário repetir a importação que já deu certo.
 */
export interface ContaDoExtrato {
  banco: number | null;
  agencia: string | null;
  conta: string | null;
  linhas: number;
}
