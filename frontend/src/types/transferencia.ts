/**
 * Transferência entre contas da mesma parceria — aplicação automática (BB Rende
 * Fácil), resgate, transferência entre contas da mesma fonte.
 *
 * Não é receita nem despesa e não vai ao Tribunal: o dinheiro continua sendo da
 * parceria. Mas muda o saldo de cada conta, e a Disponibilidade é declarada por
 * conta **e tipo** (corrente e aplicação separadas).
 */
export interface ContaDaTransferencia {
  id: string;
  banco: number;
  agencia: string;
  conta: string;
  /** 1 = corrente, 2 = investimento. */
  contaTipo: number | null;
  fonteRecursoTipo: number | null;
  apelido: string | null;
}

export interface Transferencia {
  id: string;
  ajusteId: string;
  data: string;
  valor: number;
  origem: ContaDaTransferencia;
  destino: ContaDaTransferencia;
  descricao: string | null;
  grupoOrigem: { id: string; numero: number } | null;
  grupoDestino: { id: string; numero: number } | null;
}

export interface TransferenciaPayload {
  ajusteId: string;
  data: string;
  valor: number;
  origemContaId: string;
  destinoContaId: string;
  descricao?: string | null;
}

export type SentidoTransferencia = 'APLICACAO' | 'RESGATE' | 'ENTRE_CONTAS';

export const ROTULO_SENTIDO: Record<SentidoTransferencia, string> = {
  APLICACAO: 'Aplicação',
  RESGATE: 'Resgate',
  ENTRE_CONTAS: 'Entre contas',
};

/** Espelho de `core/transferencia/transferencia.ts`: o sentido sai do tipo das contas. */
export function sentidoDaTransferencia(origemTipo: number | null, destinoTipo: number | null): SentidoTransferencia {
  const o = origemTipo ?? 1;
  const d = destinoTipo ?? 1;
  if (o === 1 && d === 2) return 'APLICACAO';
  if (o === 2 && d === 1) return 'RESGATE';
  return 'ENTRE_CONTAS';
}

/** "c/ 99999-1 — aplicação" ou o apelido, que diz numa olhada o que os números não dizem. */
export const rotuloContaTransf = (c: ContaDaTransferencia): string =>
  c.apelido || `c/ ${c.conta} — ${c.contaTipo === 2 ? 'aplicação' : 'corrente'}`;
