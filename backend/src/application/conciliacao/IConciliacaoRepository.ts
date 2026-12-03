import type { LancamentoOfx } from '@/infrastructure/parsers/parseOfx';
import type { LinhaExtrato, ContaDoExtrato, LancamentoConciliacao } from './dtos';
import type { Candidato } from '@/core/conciliacao/sugerir';
import type { ContaBancariaChave } from '@/core/conciliacao/contas';
import type { TipoLancamentoGrupo } from '@/core/conciliacao/grupo';
import type { ContaResumo } from '@/application/transferencia/ITransferenciaRepository';

/** Ids do lado do sistema, por tipo. */
export interface IdsLancamentos {
  pagamentos: string[];
  receitas: string[];
  transferenciasSaida: string[];
  transferenciasEntrada: string[];
}

/** Candidato à sugestão de par, com a descrição que a tela mostra. */
export interface CandidatoDescrito extends Candidato {
  descricao: string;
}

/** Uma transferência a criar a partir de uma linha do extrato, já conciliada. */
export interface TransferenciaDoExtrato {
  extratoId: string;
  ajusteId: string;
  origemContaId: string;
  destinoContaId: string;
  data: Date;
  valor: number;
  descricao: string;
  /** De que lado da transferência está a linha do extrato. */
  lado: 'SAIDA' | 'ENTRADA';
}

/** O que a regra do grupo precisa saber de cada lançamento escolhido. */
export interface LancamentoParaGrupo {
  id: string;
  tipo: TipoLancamentoGrupo;
  valor: number;
  ajusteId: string | null;
  conciliado: boolean;
  /** Na transferência, a conta do lado escolhido: o extrato tem de ser dela. */
  conta?: ContaBancariaChave;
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

  /**
   * Os lados ainda não conciliados das transferências do período. Com conta
   * escolhida, só o lado daquela conta — comparado pelo **id** do cadastro,
   * porque corrente e aplicação têm o mesmo número e só o id as separa.
   */
  candidatosTransferencia(
    de: string,
    ate: string,
    ajusteId?: string,
    contaBancariaId?: string,
  ): Promise<{ saidas: CandidatoDescrito[]; entradas: CandidatoDescrito[] }>;

  /** A coluna do sistema: pagamentos, receitas e lados de transferência do período. */
  lancamentos(
    de: string,
    ate: string,
    ajusteId?: string,
    conta?: ContaBancariaChave,
    contaBancariaId?: string,
  ): Promise<LancamentoConciliacao[]>;
  lancamentosPorIds(ids: IdsLancamentos): Promise<LancamentoParaGrupo[]>;

  /** As contas do cadastro que o ajuste declara (com tipo e fonte). */
  contasCadastroDoAjuste(ajusteId: string): Promise<ContaResumo[]>;

  /**
   * Cria as transferências e concilia cada uma com a sua linha, numa
   * transação só: ou todas entram, ou nenhuma.
   */
  lancarTransferencias(itens: TransferenciaDoExtrato[]): Promise<{ numeros: number[] }>;

  /**
   * Grava o grupo numa transação. Recusa (e desfaz) se alguma linha ou
   * lançamento tiver sido conciliado por outra pessoa no meio do caminho.
   */
  criarGrupo(dados: {
    extratoIds: string[];
    pagamentoIds: string[];
    receitaIds: string[];
    transferenciaSaidaIds: string[];
    transferenciaEntradaIds: string[];
    observacao: string | null;
  }): Promise<{ id: string; numero: number }>;

  /** Desfaz o par inteiro. Falso quando o grupo não existe (ou é de outro órgão). */
  desfazerGrupo(id: string): Promise<boolean>;
}
