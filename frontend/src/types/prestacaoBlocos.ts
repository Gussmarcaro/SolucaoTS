export type TipoDocumento = 'CPF' | 'CNPJ' | 'RNE';

/**
 * Espécie do documento fiscal — **controle interno, não transmitida**.
 *
 * O bloco `documentos_fiscais` do schema v1.14 não tem campo de espécie e usa
 * `additionalProperties: false`: não há onde declará-la no envio. A lista é do
 * órgão, para organizar o arquivo e a conferência.
 */
export type TipoDocumentoFiscal =
  | 'NOTA_FISCAL'
  | 'NOTA_FISCAL_ELETRONICA'
  | 'NOTA_PRESTACAO_SERVICOS'
  | 'NOTA_PRESTACAO_SERVICOS_ELETRONICA'
  | 'RECIBO'
  | 'FATURA';

export const TIPO_DOCUMENTO_FISCAL_LABEL: Record<TipoDocumentoFiscal, string> = {
  NOTA_FISCAL: 'Nota Fiscal',
  NOTA_FISCAL_ELETRONICA: 'Nota Fiscal Eletrônica',
  NOTA_PRESTACAO_SERVICOS: 'Nota Prestação de Serviços',
  NOTA_PRESTACAO_SERVICOS_ELETRONICA: 'Nota Prestação de Serviços Eletrônica',
  RECIBO: 'Recibos',
  FATURA: 'Fatura',
};

/**
 * Retenção do documento fiscal — **controle interno, não transmitida**.
 *
 * O TCESP recebe só o valor (`valor_encargos`, obrigatório e numérico); qual
 * tributo foi retido não tem campo no schema.
 */
export type TipoRetencao = 'IRRF' | 'ISSQN' | 'PIS' | 'COFINS' | 'IR' | 'CSSL' | 'INSS';

export const TIPO_RETENCAO_LABEL: Record<TipoRetencao, string> = {
  IRRF: 'IRRF',
  ISSQN: 'ISSQN',
  PIS: 'PIS',
  COFINS: 'COFINS',
  IR: 'IR',
  CSSL: 'CSSL',
  INSS: 'INSS',
};

export interface DocumentoFiscal {
  id: string;
  /**
   * Vínculo antigo com a prestação — nulo nas notas lançadas pelo Financeiro.
   * Quais prestações apropriam a nota passou a ser `PrestacaoDocumentoFiscal`
   * no servidor; este campo sai quando a migração fechar.
   */
  prestacaoId: string | null;
  numero: string;
  credorTipoDoc: TipoDocumento;
  credorNumeroDoc: string;
  credorNome: string | null;
  contratoNumero: string | null;
  contratoFirmadoId: string | null;
  /** Contrato da prestação a que a nota se refere — herda as categorias. */
  contratoId: string | null;
  descricao: string;
  dataEmissao: string;
  /** Quando a nota vence — dirige o Contas a Pagar. Controle interno. */
  dataVencimento?: string | null;
  estadoEmissor: number | null;
  valorBruto: number;
  valorEncargos: number;
  /** Qual retenção o valor acima representa — controle interno. */
  retencaoTipo: TipoRetencao | null;
  /** Detalhamento por tributo; soma o valorEncargos. Vazio nas notas antigas. */
  retencoes: { tipo: TipoRetencao; valor: number }[];
  /** Controle interno — ver `TipoDocumentoFiscal`. */
  tipoDocumento: TipoDocumentoFiscal | null;
  categoriaDespesaTipo: number;
  /**
   * Rubrica do Plano de Aplicação do ajuste — **controle interno**.
   * Texto, não vínculo: reimportar o plano recria os itens.
   */
  propostaCategoria: string | null;
  propostaSubcategoria: string | null;
  /**
   * Digitalização da nota, quando anexada. O conteúdo não vem no JSON — só o
   * que a tela precisa para oferecer o download.
   */
  arquivoNome: string | null;
  arquivoTamanho: number | null;
  arquivoEnviadoEm: string | null;
  /** Verdadeiro quando esta despesa é uma folha de pagamento. */
  folhaPagamento: boolean;
  rateioProveniente: boolean;
  /** Parceria da despesa. Nula na rateada: ela é de várias. */
  ajusteId: string | null;
  /** Método de rateio aplicado — um só, garantido pela chave estrangeira. */
  rateioId: string | null;
  rateioPercentual: number | null;
}

export interface DocumentoFiscalPayload {
  /** Parceria da despesa; o servidor a descarta na nota rateada. */
  ajusteId?: string | null;
  numero: string;
  credorTipoDoc: TipoDocumento;
  credorNumeroDoc: string;
  credorNome?: string | null;
  contratoNumero?: string | null;
  contratoFirmadoId?: string | null;
  contratoId?: string | null;
  descricao: string;
  dataEmissao: string;
  /** Ausente = não mexe no gravado; vazio/null = apaga. */
  dataVencimento?: string | null;
  estadoEmissor?: number | null;
  valorBruto: number;
  valorEncargos?: number | null;
  retencaoTipo?: TipoRetencao | null;
  retencoes?: { tipo: TipoRetencao; valor: number }[];
  tipoDocumento?: TipoDocumentoFiscal | null;
  categoriaDespesaTipo: number;
  propostaCategoria?: string | null;
  propostaSubcategoria?: string | null;
  folhaPagamento?: boolean;
  rateioProveniente?: boolean;
  rateioId?: string | null;
  rateioPercentual?: number | null;
}

export type MeioPagamento = 'BANCO' | 'FUNDO_FIXO';

export interface Pagamento {
  id: string;
  /**
   * Prestação que se apropriou deste lançamento, ou `null` enquanto nenhuma o
   * fez — ele é lançado no Financeiro, antes de existir prestação.
   */
  prestacaoId: string | null;
  /** Órgão dono; parceria a que pertence. Nulos só nos gravados antes da mudança. */
  clienteId?: string | null;
  ajusteId?: string | null;
  documentoFiscalId: string | null;
  documentoNumero: string | null;
  dataPagamento: string;
  valor: number;
  fonteRecursoTipo: number;
  meioPagamento: MeioPagamento;
  banco: number | null;
  agencia: number | null;
  contaCorrente: string | null;
  numeroTransacao: string | null;
}

export interface PagamentoPayload {
  /** Parceria do lançamento. Opcional: a apropriação pela prestação também a define. */
  ajusteId?: string | null;
  documentoFiscalId?: string | null;
  dataPagamento: string;
  valor: number;
  fonteRecursoTipo: number;
  meioPagamento: MeioPagamento;
  banco?: number | null;
  agencia?: number | null;
  contaCorrente?: string | null;
  numeroTransacao?: string | null;
}

/**
 * Uma nota vista **de dentro de uma prestação**.
 *
 * É a nota do órgão mais o que a ligação acrescenta: o percentual apropriado e
 * o contrato daquela prestação. O `valorApropriado` vem calculado do servidor
 * para a tela não repetir a conta — e não repetir significa não divergir.
 */
export interface DocumentoFiscalApropriado extends DocumentoFiscal {
  percentual: number;
  contratoIdPrestacao: string | null;
  valorApropriado: number;
}
