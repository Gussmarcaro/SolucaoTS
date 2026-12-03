import { http } from './http';
import type { ContaDaTransferencia, Transferencia, TransferenciaPayload } from '@/types/transferencia';

/** Transferências entre contas — Execução → Financeiro, sempre dentro de uma parceria. */
export const transferenciasApi = {
  listar: async (ajusteId: string): Promise<Transferencia[]> => {
    const { data } = await http.get<Transferencia[]>('/transferencias', { params: { ajusteId } });
    return data;
  },
  /** As contas do cadastro que a parceria declara — as únicas entre as quais se transfere. */
  contas: async (ajusteId: string): Promise<ContaDaTransferencia[]> => {
    const { data } = await http.get<ContaDaTransferencia[]>('/transferencias/contas', { params: { ajusteId } });
    return data;
  },
  criar: async (payload: TransferenciaPayload): Promise<Transferencia> => {
    const { data } = await http.post<Transferencia>('/transferencias', payload);
    return data;
  },
  atualizar: async (id: string, payload: TransferenciaPayload): Promise<Transferencia> => {
    const { data } = await http.put<Transferencia>(`/transferencias/${id}`, payload);
    return data;
  },
  excluir: async (id: string): Promise<void> => {
    await http.delete(`/transferencias/${id}`);
  },
};
