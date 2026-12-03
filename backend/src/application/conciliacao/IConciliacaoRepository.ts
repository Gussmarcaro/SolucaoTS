import type { LancamentoOfx } from '@/infrastructure/parsers/parseOfx';
import type { LinhaExtrato, ContaDoExtrato, LancamentoConciliacao } from './dtos';
import type { Candidato } from '@/core/conciliacao/sugerir';
import type { ContaBancariaChave } from '@/core/conciliacao/contas';

/** O que a regra do grupo precisa saber de cada lançamento escolhido. */
export interface LancamentoParaGrupo {
  id: string;
  tipo: 'PAGAMENTO' | 'RECEITA';
  valor: number;
  ajusteId: string | null;
  conciliado: boolean;
}

export interface IConciliacaoRepository {
  /**
   * Grava as linhas novas do extrato. Reimportar o mesmo período não duplica
   * nada — nem quando o OFX vem sem agência (ver a implementação).
   */
  importar(
    conta: { banco: number | null; agencia: string | null; conta: string | null },
    lancamentos: LancamentoOfx[],
  ): Promise<{ novas: number; repetidas: number }>;

  listar(filtros: { de?: string; ate?: string }): Promise<LinhaExtrato[]>;
  buscarPorId(id: string): Promise<LinhaExtrato | null>;
  buscarPorIds(ids: string[]): Promise<LinhaExtrato[]>;

  /** Marca ou desmarca "ignorar" (tarifa, rendimento). Não mexe em grupo. */
  ignorar(id: string, ignorado: boolean, observacao: string | null): Promise<LinhaExtrato>;

  contasDoAjuste(ajusteId: string): Promise<ContaBancariaChave[]>;
  contaPorId(contaBancariaId: string): Promise<ContaBancariaChave | null>;
  contasDoExtrato(filtros: { de?: string; ate?: string }): Promise<ContaDoExtrato[]>;

  /** Lançamentos ainda sem conciliação — o universo da sugestão de par. */
  candidatosPagamento(de: string, ate: string, ajusteId?: string, conta?: ContaBancariaChave): Promise<Candidato[]>;
  candidatosReceita(de: string, ate: string, ajusteId?: string, conta?: ContaBancariaChave): Promise<Candidato[]>;
  descreverLancamentos(
    ids: { pagamentos: string[]; receitas: string[] },
  ): Promise<Map<string, { descricao: string; valor: number; data: string }>>;

  /** A coluna do sistema: pagamentos e receitas do período, conciliados ou não. */
  lancamentos(de: string, ate: string, ajusteId?: string, conta?: ContaBancariaChave): Promise<LancamentoConciliacao[]>;
  lancamentosPorIds(ids: { pagamentos: string[]; receitas: string[] }): Promise<LancamentoParaGrupo[]>;

  /**
   * Grava o grupo numa transação. Recusa (e desfaz) se alguma linha ou
   * lançamento tiver sido conciliado por outra pessoa no meio do caminho.
   */
  criarGrupo(dados: {
    extratoIds: string[];
    pagamentoIds: string[];
    receitaIds: string[];
    observacao: string | null;
  }): Promise<{ id: string; numero: number }>;

  /** Desfaz o par inteiro. Falso quando o grupo não existe (ou é de outro órgão). */
  desfazerGrupo(id: string): Promise<boolean>;
}
