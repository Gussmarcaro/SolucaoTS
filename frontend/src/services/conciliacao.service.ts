import { http } from './http';
import type {
  ConciliarPayload,
  ContaDoExtrato,
  LancamentoConciliacao,
  LancamentoPendente,
  LinhaExtrato,
  ResultadoImportacaoOfx,
} from '@/types/conciliacao';

export const conciliacaoApi = {
  listar: async (params: { de?: string; ate?: string; ajusteId?: string; contaBancariaId?: string }): Promise<LinhaExtrato[]> => {
    const { data } = await http.get<LinhaExtrato[]>('/conciliacao', { params });
    return data;
  },

  /**
   * O que foi lançado e o banco ainda não confirmou — o outro lado da
   * conciliação. Exige o período: sem ele a consulta varreria o órgão inteiro.
   */
  pendentes: async (params: { de: string; ate: string; ajusteId?: string; contaBancariaId?: string }): Promise<LancamentoPendente[]> => {
    const { data } = await http.get<LancamentoPendente[]>('/conciliacao/pendentes', { params });
    return data;
  },

  /**
   * De quais contas é o extrato importado — só para explicar lista vazia.
   *
   * **Sem `ajusteId`**: a pergunta nasce justamente quando o recorte por
   * ajuste escondeu tudo, então recortá-la devolveria o mesmo nada.
   */
  contasDoExtrato: async (params: { de?: string; ate?: string }): Promise<ContaDoExtrato[]> => {
    const { data } = await http.get<ContaDoExtrato[]>('/conciliacao/contas', { params });
    return data;
  },

  /** O OFX vai como multipart; o buffer é lido no servidor e não se guarda o arquivo. */
  importar: async (file: File): Promise<ResultadoImportacaoOfx> => {
    const fd = new FormData();
    fd.append('file', file);
    const { data } = await http.post<ResultadoImportacaoOfx>('/conciliacao/importar', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  conciliar: async (id: string, payload: ConciliarPayload): Promise<LinhaExtrato> => {
    const { data } = await http.put<LinhaExtrato>(`/conciliacao/${id}`, payload);
    return data;
  },

  /** A coluna do sistema: pagamentos e receitas do período, conciliados ou não. */
  lancamentos: async (params: Filtros): Promise<LancamentoConciliacao[]> => {
    const { data } = await http.get<LancamentoConciliacao[]>('/conciliacao/lancamentos', { params });
    return data;
  },

  /** Par N:N: várias linhas do extrato contra vários lançamentos, somas iguais. */
  criarGrupo: async (
    payload: {
      extratoIds: string[];
      pagamentoIds: string[];
      receitaIds: string[];
      transferenciaSaidaIds?: string[];
      transferenciaEntradaIds?: string[];
      observacao?: string;
    },
    params: Filtros,
  ): Promise<{ id: string; numero: number }> => {
    const { data } = await http.post<{ id: string; numero: number }>('/conciliacao/grupos', payload, { params });
    return data;
  },

  /**
   * "Lançar como transferência": a linha do extrato vira a transferência e já
   * sai conciliada. Débito vai da conta do extrato para a contrapartida
   * (aplicação); crédito faz o caminho inverso (resgate).
   */
  lancarTransferencias: async (
    payload: { extratoIds: string[]; contrapartidaContaId: string; contaExtratoId?: string },
    params: Filtros,
  ): Promise<{ lancadas: number; numeros: number[] }> => {
    const { data } = await http.post<{ lancadas: number; numeros: number[] }>('/conciliacao/transferencias', payload, { params });
    return data;
  },

  desfazerGrupo: async (id: string): Promise<void> => {
    await http.delete(`/conciliacao/grupos/${id}`);
  },

  conciliarSugeridas: async (extratoIds: string[], params: Filtros): Promise<{ conciliadas: number; recusadas: string[] }> => {
    const { data } = await http.post<{ conciliadas: number; recusadas: string[] }>('/conciliacao/sugeridas', { extratoIds }, { params });
    return data;
  },
};

type Filtros = { de?: string; ate?: string; ajusteId?: string; contaBancariaId?: string };
