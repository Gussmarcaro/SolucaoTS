/**
 * Contas a pagar — "o que temos para pagar semana que vem?".
 *
 * Responde pela **data de vencimento** da nota, que é a pergunta do dia a dia
 * do financeiro. Os quadros de despesa do período (`despesasPeriodo`) olham
 * para a emissão e para o pagamento, e respondem outra coisa: o fechamento.
 *
 * ## O valor devido é o líquido, não o bruto
 *
 * O credor recebe a nota **menos as retenções** — IRRF, ISS, INSS vão ao
 * fisco pela guia, não ao fornecedor. Comparar o pago com o bruto deixaria
 * toda nota com retenção "parcialmente paga" para sempre, com o saldo igual
 * às retenções, e o relatório ensinaria a desconfiar dele.
 *
 * ## A parcela da nota rateada
 *
 * Dentro de um ajuste, a nota rateada entra pela fatia dele (e só os
 * pagamentos dele contam). No órgão inteiro, entra pela soma das fatias das
 * **parcerias** — a fatia do recurso próprio a entidade paga com dinheiro
 * dela, fora daqui, e contá-la deixaria a nota eternamente em aberto.
 * Quem calcula as fatias é o repositório, com o mesmo `ratearValor` de
 * sempre; esta função recebe o valor já recortado.
 *
 * Função pura, conferida sem banco.
 */

export type SituacaoConta = 'PAGA' | 'VENCIDA' | 'VENCE_HOJE' | 'A_VENCER' | 'SEM_VENCIMENTO';

export interface ContaBruta {
  id: string;
  /** `YYYY-MM-DD`, ou nulo quando a nota não tem vencimento informado. */
  dataVencimento: string | null;
  /** O que é devido ao credor neste recorte — o líquido, ou a parcela dele. */
  valorDevido: number;
  pagamentos: { data: string; valor: number }[];
}

export interface Conta {
  id: string;
  dataVencimento: string | null;
  valorDevido: number;
  pago: number;
  /** Quanto falta pagar (nunca negativo). */
  saldo: number;
  situacao: SituacaoConta;
  /** Há pagamento e ainda há saldo. */
  parcial: boolean;
  /**
   * Dias até o vencimento: positivo = falta; negativo = atraso; 0 = hoje.
   * Nulo sem vencimento.
   */
  dias: number | null;
  /** Data do último pagamento, ou nula. */
  ultimoPagamento: string | null;
}

const cent = (n: number) => Math.round(n * 100) / 100;

/** Dias entre duas datas ISO, sem fuso: as duas são lidas como meia-noite UTC. */
export function diasEntre(de: string, ate: string): number {
  const a = Date.UTC(+de.slice(0, 4), +de.slice(5, 7) - 1, +de.slice(8, 10));
  const b = Date.UTC(+ate.slice(0, 4), +ate.slice(5, 7) - 1, +ate.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

/**
 * A situação de uma nota em relação a `hoje`.
 *
 * **Paga vence tudo**: nota quitada não está "vencida", mesmo que o
 * vencimento tenha passado — o atraso, se houve, é história, não pendência.
 * Tolerância de meio centavo, pela mesma razão de sempre: dízima de rateio
 * não pode deixar R$ 0,00 em aberto.
 */
export function avaliarConta(c: ContaBruta, hoje: string): Conta {
  const pago = cent(c.pagamentos.reduce((s, p) => s + p.valor, 0));
  const valorDevido = cent(c.valorDevido);
  const saldo = Math.max(cent(valorDevido - pago), 0);
  const quitada = saldo < 0.005;
  const dias = c.dataVencimento ? diasEntre(hoje, c.dataVencimento) : null;

  const situacao: SituacaoConta = quitada
    ? 'PAGA'
    : dias === null
      ? 'SEM_VENCIMENTO'
      : dias < 0
        ? 'VENCIDA'
        : dias === 0
          ? 'VENCE_HOJE'
          : 'A_VENCER';

  const ultimoPagamento = c.pagamentos.reduce<string | null>(
    (u, p) => (u === null || p.data > u ? p.data : u),
    null,
  );

  return {
    id: c.id,
    dataVencimento: c.dataVencimento,
    valorDevido,
    pago,
    saldo: quitada ? 0 : saldo,
    situacao,
    parcial: !quitada && pago > 0,
    dias,
    ultimoPagamento,
  };
}

export type FiltroSituacao = 'ABERTAS' | 'PAGAS' | 'TODAS';

export interface TotaisContas {
  /** Soma do devido das linhas listadas. */
  devido: number;
  pago: number;
  saldo: number;
  /** Quantas linhas, por situação. */
  quantidade: Record<SituacaoConta, number>;
}

/**
 * Avalia, filtra pela situação e ordena pelo vencimento.
 *
 * Vencimento mais próximo primeiro — é a ordem em que se paga. Sem
 * vencimento vai para o fim, que é onde está o que ninguém programou.
 */
export function contasAPagar(
  notas: ContaBruta[],
  hoje: string,
  filtro: FiltroSituacao,
): { contas: Conta[]; totais: TotaisContas } {
  const contas = notas
    .map((n) => avaliarConta(n, hoje))
    .filter((c) =>
      filtro === 'TODAS' ? true : filtro === 'PAGAS' ? c.situacao === 'PAGA' : c.situacao !== 'PAGA',
    )
    .sort(
      (a, b) =>
        (a.dataVencimento ?? '9999-99-99').localeCompare(b.dataVencimento ?? '9999-99-99') ||
        b.saldo - a.saldo,
    );

  const quantidade: Record<SituacaoConta, number> = {
    PAGA: 0,
    VENCIDA: 0,
    VENCE_HOJE: 0,
    A_VENCER: 0,
    SEM_VENCIMENTO: 0,
  };
  let devido = 0;
  let pago = 0;
  let saldo = 0;
  for (const c of contas) {
    quantidade[c.situacao]++;
    devido = cent(devido + c.valorDevido);
    pago = cent(pago + c.pago);
    saldo = cent(saldo + c.saldo);
  }

  return { contas, totais: { devido, pago, saldo, quantidade } };
}
