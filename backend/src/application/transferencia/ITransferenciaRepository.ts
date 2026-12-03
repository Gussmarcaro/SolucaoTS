import type { ContaDaTransferencia } from '@/core/transferencia/transferencia';

/** Conta como a tela a mostra: o cadastro mais o apelido. */
export interface ContaResumo extends ContaDaTransferencia {
  apelido: string | null;
}

/** Uma transferência, como a tela a recebe. */
export interface Transferencia {
  id: string;
  ajusteId: string;
  data: string;
  valor: number;
  origem: ContaResumo;
  destino: ContaResumo;
  descricao: string | null;
  /** Os pares de conciliação de cada lado (P7), quando conciliado. */
  grupoOrigem: { id: string; numero: number } | null;
  grupoDestino: { id: string; numero: number } | null;
}

export interface GravarTransferencia {
  ajusteId: string;
  data: Date;
  valor: number;
  origemContaId: string;
  destinoContaId: string;
  descricao: string | null;
}

export interface ITransferenciaRepository {
  listar(ajusteId: string, periodo?: { de?: Date; ate?: Date }): Promise<Transferencia[]>;
  buscarPorId(id: string): Promise<Transferencia | null>;
  /**
   * As contas do **cadastro** que o ajuste declara — as únicas entre as quais
   * se transfere. Vazio quando o ajuste não existe (ou é de outro órgão).
   */
  contasDoAjuste(ajusteId: string): Promise<ContaResumo[]>;
  criar(dados: GravarTransferencia): Promise<Transferencia>;
  atualizar(id: string, dados: GravarTransferencia): Promise<Transferencia>;
  excluir(id: string): Promise<void>;
}
