import { http } from './http';
import type {
  Desconto,
  DescontoPayload,
  Devolucao,
  DevolucaoPayload,
  Disponibilidade,
  DisponibilidadePayload,
  Receita,
  ReceitaPayload,
} from '@/types/prestacaoBlocos2';

/** CRUD genérico de um bloco simples aninhado à prestação. */
function crud<T, P>(path: string) {
  const base = (prestacaoId: string) => `/prestacoes/${prestacaoId}/${path}`;
  return {
    listar: (prestacaoId: string) => http.get<T[]>(base(prestacaoId)).then((r) => r.data),
    criar: (prestacaoId: string, payload: P) => http.post<T>(base(prestacaoId), payload).then((r) => r.data),
    atualizar: (prestacaoId: string, id: string, payload: P) =>
      http.put<T>(`${base(prestacaoId)}/${id}`, payload).then((r) => r.data),
    excluir: (prestacaoId: string, id: string) => http.delete(`${base(prestacaoId)}/${id}`).then(() => undefined),
  };
}

import type {
  Empregado,
  EmpregadoPayload,
  Glosa,
  GlosaPayload,
} from '@/types/prestacaoBlocos3';
import type {
  EmpenhoPrestacao,
  EmpenhoPrestacaoPayload,
  Repasse,
  RepassePayload,
} from '@/types/prestacaoBlocos4';
import type {
  BemPrestacao,
  BemPrestacaoPayload,
  ServidorPrestacao,
  ServidorPrestacaoPayload,
} from '@/types/prestacaoBlocos5';
import type { AfericaoMeta, AfericaoMetaPayload } from '@/types/prestacaoBlocos6';

export const receitasApi = crud<Receita, ReceitaPayload>('receitas');
export const disponibilidadesApi = crud<Disponibilidade, DisponibilidadePayload>('disponibilidades');

/** O saldo contábil que os lançamentos sustentam, conta a conta, em 31/12. */
export interface SaldoSugerido {
  banco: number | null;
  agencia: string | number | null;
  conta: string | null;
  /** 1 = corrente, 2 = investimento: corrente e aplicação de mesmo número são duas contas. */
  contaTipo: number;
  entradas: number;
  saidas: number;
  saldoContabil: number;
  /** Quantos lançamentos sustentam o número — zero merece desconfiança. */
  lancamentos: number;
}

export const saldosSugeridosApi = {
  async obter(prestacaoId: string): Promise<SaldoSugerido[]> {
    const { data } = await http.get<SaldoSugerido[]>(
      `/prestacoes/${prestacaoId}/disponibilidades-sugeridas`,
    );
    return data;
  },
};

/**
 * Saldo do fundo fixo — valor único do bloco Disponibilidades (irmão de
 * `saldos` no JSON), obrigatório no schema do TCESP.
 */
export const saldoFundoFixoApi = {
  async obter(prestacaoId: string): Promise<number> {
    const { data } = await http.get<{ saldoFundoFixo: number }>(`/prestacoes/${prestacaoId}/saldo-fundo-fixo`);
    return data.saldoFundoFixo;
  },
  async salvar(prestacaoId: string, saldoFundoFixo: number): Promise<number> {
    const { data } = await http.put<{ saldoFundoFixo: number }>(`/prestacoes/${prestacaoId}/saldo-fundo-fixo`, {
      saldoFundoFixo,
    });
    return data.saldoFundoFixo;
  },
};
export const descontosApi = crud<Desconto, DescontoPayload>('descontos');
export const devolucoesApi = crud<Devolucao, DevolucaoPayload>('devolucoes');
export const glosasApi = crud<Glosa, GlosaPayload>('glosas');
export const empregadosApi = crud<Empregado, EmpregadoPayload>('empregados');
export const empenhosApi = crud<EmpenhoPrestacao, EmpenhoPrestacaoPayload>('empenhos');
export const repassesApi = crud<Repasse, RepassePayload>('repasses');
export const bensApi = crud<BemPrestacao, BemPrestacaoPayload>('bens');
export const servidoresApi = crud<ServidorPrestacao, ServidorPrestacaoPayload>('servidores-cedidos');
export const afericoesApi = crud<AfericaoMeta, AfericaoMetaPayload>('relatorio-atividades');

// ---- Apropriação de receitas ----
export const receitasSelecao = {
  apropriados: (prestacaoId: string) => receitasApi.listar(prestacaoId),
  candidatos: async (prestacaoId: string): Promise<Receita[]> => {
    const { data } = await http.get<Receita[]>(`/prestacoes/${prestacaoId}/receitas/candidatos`);
    return data;
  },
  apropriar: async (prestacaoId: string, id: string): Promise<void> => {
    await http.post(`/prestacoes/${prestacaoId}/receitas/${id}/apropriar`);
  },
  desapropriar: async (prestacaoId: string, id: string): Promise<void> => {
    await http.delete(`/prestacoes/${prestacaoId}/receitas/${id}/apropriar`);
  },
};
