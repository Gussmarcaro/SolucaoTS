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

/**
 * Retenção do documento fiscal — **controle interno, não transmitida**.
 *
 * O TCESP recebe só o valor (`valor_encargos`, obrigatório e numérico); qual
 * tributo foi retido não tem campo no schema.
 */
export type TipoRetencao = 'IRRF' | 'ISSQN' | 'PIS' | 'COFINS' | 'IR' | 'CSSL' | 'INSS';

export const TIPOS_RETENCAO: TipoRetencao[] = ['IRRF', 'ISSQN', 'PIS', 'COFINS', 'IR', 'CSSL', 'INSS'];

export const TIPOS_DOCUMENTO_FISCAL: TipoDocumentoFiscal[] = [
  'NOTA_FISCAL',
  'NOTA_FISCAL_ELETRONICA',
  'NOTA_PRESTACAO_SERVICOS',
  'NOTA_PRESTACAO_SERVICOS_ELETRONICA',
  'RECIBO',
  'FATURA',
];

/** Uma retenção da nota: o tributo e quanto dele foi retido. */
export interface RetencaoDocumento {
  tipo: TipoRetencao;
  valor: number;
}

/** Entidade de domínio — Documento Fiscal (bloco da prestação). */
export interface DocumentoFiscal {
  id: string;
  /**
   * Vínculo antigo com a prestação — **em migração**.
   *
   * A nota passou a ser do órgão, e quais prestações a apropriam agora está em
   * `PrestacaoDocumentoFiscal`. O campo continua aqui, nulo nas notas novas,
   * enquanto as duas formas convivem; sai quando o backfill terminar.
   */
  prestacaoId: string | null;
  /** Órgão dono da nota. Nulo só nas gravadas antes desta mudança. */
  clienteId: string | null;
  numero: string;
  credorTipoDoc: TipoDocumento;
  credorNumeroDoc: string;
  credorNome: string | null;
  contratoNumero: string | null;
  /** Contrato do cadastro do orgao de onde a nota veio; null nas digitadas antes do vinculo. */
  contratoFirmadoId: string | null;
  /** Contrato da prestação a que a nota se refere — herda as categorias. */
  contratoId: string | null;
  descricao: string;
  dataEmissao: string; // 'YYYY-MM-DD'
  /** Quando a nota vence (`YYYY-MM-DD`). Nulo nas notas sem vencimento informado. */
  dataVencimento: string | null;
  estadoEmissor: number | null;
  valorBruto: number;
  valorEncargos: number; // >= 0 e < valorBruto — é o valor_encargos do envio
  /**
   * O detalhamento por tributo, que **soma** `valorEncargos`.
   *
   * Uma nota de serviço costuma reter IRRF, PIS, COFINS e CSLL juntos. O total
   * é o que o TCESP recebe; a quebra é o que permite recolher cada tributo na
   * guia certa. Vazia nas notas gravadas antes deste detalhamento.
   */
  retencoes: RetencaoDocumento[];
  /**
   * Qual retenção o valor representa — **legado**.
   *
   * Substituído por `retencoes`. Continua preenchido quando há exatamente uma,
   * para não regredir o que já dependia dele.
   */
  retencaoTipo: TipoRetencao | null;
  /** Espécie do documento — controle interno; ver `TipoDocumentoFiscal`. */
  tipoDocumento: TipoDocumentoFiscal | null;
  categoriaDespesaTipo: number;
  /**
   * Rubrica do Plano de Aplicação do ajuste — **controle interno**.
   * Texto, não vínculo: reimportar o plano recria os itens (ver o schema).
   */
  propostaCategoria: string | null;
  propostaSubcategoria: string | null;
  /**
   * Digitalização da nota, quando anexada. O **conteúdo** não vem aqui: só o
   * que a tela precisa para oferecer o download.
   */
  arquivoNome: string | null;
  arquivoTamanho: number | null;
  arquivoEnviadoEm: string | null;
  /** Parceria da despesa. Nula na rateada: ela é de várias — ver o schema. */
  ajusteId: string | null;
  /** `true` quando esta "nota" é uma folha de pagamento — ver o schema. */
  folhaPagamento: boolean;
  rateioProveniente: boolean;
  /** Método de rateio aplicado — um só, garantido pela chave estrangeira. */
  rateioId: string | null;
  rateioPercentual: number | null;
}
