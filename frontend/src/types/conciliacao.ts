export type TipoLancamentoExtrato = 'CREDITO' | 'DEBITO';

/**
 * O lado do sistema num par. A transferência entre contas entra por um dos dois
 * lados: a saída no extrato da conta de origem, a entrada no da de destino.
 */
export type TipoLancamentoGrupo = 'PAGAMENTO' | 'RECEITA' | 'TRANSF_SAIDA' | 'TRANSF_ENTRADA';

/** O que entra na conta soma; o que sai subtrai. Espelho do core. */
export const sinalDoTipo = (tipo: TipoLancamentoGrupo): 1 | -1 =>
  tipo === 'RECEITA' || tipo === 'TRANSF_ENTRADA' ? 1 : -1;

export const ROTULO_TIPO_LANCAMENTO: Record<TipoLancamentoGrupo, string> = {
  PAGAMENTO: 'Pagamento',
  RECEITA: 'Receita',
  TRANSF_SAIDA: 'Transferência (saída)',
  TRANSF_ENTRADA: 'Transferência (entrada)',
};

/** Uma linha do extrato bancário, com a sugestão de par quando há uma só. */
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
  /** O par de conciliação (N:N) a que a linha pertence, com o número "P7". */
  grupo: { id: string; numero: number } | null;
  conciliadoEm: string | null;
  ignorado: boolean;
  observacao: string | null;
  /** Calculada na consulta, nunca gravada — ver o caso de uso. */
  sugestao: {
    id: string;
    tipo: TipoLancamentoGrupo;
    descricao: string;
    valor: number;
    data: string;
  } | null;
  /** O histórico parece aplicação/resgate automático ("BB RENDE FÁCIL"). Só destaca. */
  pareceTransferencia: boolean;
}

export interface ResultadoImportacaoOfx {
  banco: number | null;
  agencia: string | null;
  conta: string | null;
  periodo: { inicial: string | null; final: string | null };
  lidas: number;
  novas: number;
  repetidas: number;
  erros: string[];
}

export interface ConciliarPayload {
  pagamentoId?: string | null;
  receitaId?: string | null;
  ignorado?: boolean;
  observacao?: string | null;
}

/**
 * Um lançamento do sistema que ainda não apareceu no extrato.
 *
 * O outro lado da conciliação: a tela nasceu perguntando "esta linha do banco
 * tem par?", que só faz sentido depois de importar o OFX. Esta pergunta — "o
 * que lancei e o banco ainda não confirmou?" — vale desde antes, e é a que
 * mostra pagamento que não saiu e repasse que não caiu.
 */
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

export interface LancamentoPendente {
  id: string;
  tipo: 'PAGAMENTO' | 'RECEITA';
  descricao: string;
  valor: number;
  data: string;
}

/**
 * Uma conta presente no extrato já importado.
 *
 * A tela usa só para **explicar lista vazia**: dentro de um ajuste as linhas
 * são recortadas pelas contas dele, e um extrato de outra conta some inteiro.
 */
export interface ContaDoExtrato {
  banco: number | null;
  agencia: string | null;
  conta: string | null;
  linhas: number;
}

/*
 * A conta do painel de soma — espelho de `core/conciliacao/grupo.ts`.
 *
 * Em centavos inteiros, como lá: a tela só libera "Conciliar" quando a
 * diferença é zero, e o servidor recusa com qualquer centavo de diferença. Se
 * as duas contas divergissem, o botão acenderia para um par que o servidor
 * recusa. `conciliacao.test.ts` trava os mesmos casos dos dois lados.
 */
export const centavos = (v: number): number => Math.round(v * 100);

/** Extrato com sinal (crédito +, débito −), em centavos. */
export const somaExtrato = (linhas: Pick<LinhaExtrato, 'valor'>[]): number =>
  linhas.reduce((s, l) => s + centavos(l.valor), 0);

/** Sistema em centavos: entrada (receita, transferência recebida) soma; saída subtrai. */
export const somaLancamentos = (itens: Pick<LancamentoConciliacao, 'tipo' | 'valor'>[]): number =>
  itens.reduce((s, i) => s + sinalDoTipo(i.tipo) * centavos(Math.abs(i.valor)), 0);
