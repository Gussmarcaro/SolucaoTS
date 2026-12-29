export type TipoAjuste =
  | 'CONTRATO_GESTAO'
  | 'CONVENIO'
  | 'TERMO_COLABORACAO'
  | 'TERMO_FOMENTO'
  | 'TERMO_PARCERIA';

export type Periodicidade = 'ANUAL' | 'QUADRIMESTRAL';
export type StatusAjuste = 'EM_ELABORACAO' | 'ENVIADO';

/** Entidade de domínio — Ajuste (Convênio, Termo, Contrato de Gestão…). */
/** Conta bancária declarada no ajuste. */
export interface ContaBancariaAjuste {
  id: string;
  /** Conta do cadastro do órgão de onde esta foi escolhida; null nas digitadas. */
  contaBancariaId: string | null;
  banco: number;
  agencia: number;
  conta: string;
  contaTipo: number | null;
  /** Fonte de recurso que entra nesta conta; null nas cadastradas antes da regra. */
  fonteRecursoTipo: number | null;
  apelido: string | null;
}

export interface Ajuste {
  id: string;
  clienteId: string | null;
  orgaoNome: string | null; // nome do órgão prestador (join p/ exibição)
  entidadeBeneficiariaId: string;
  entidadeNome: string; // razão social da beneficiária (join p/ exibição)
  tipoAjuste: TipoAjuste;
  /** Descrição curta para identificar o ajuste nas telas — não vai ao TCESP. */
  descricaoResumida: string | null;
  codigoAjuste: string;
  numero: string | null;
  objeto: string;
  valorGlobal: number;
  /**
   * Quanto o ajuste vale **hoje**: o global mais os acréscimos e menos as
   * supressões dos termos aditivos.
   *
   * Derivado no servidor, e não somado na tela, pela razão de sempre: a tela do
   * Plano não carrega os aditivos, e duas contas para o mesmo número
   * divergiriam — justamente o número contra o qual o plano é conferido.
   */
  valorGlobalEfetivo: number;
  dataAssinatura: string; // 'YYYY-MM-DD'
  vigenciaInicial: string | null;
  vigenciaFinal: string | null;
  /** 'AAAA-MM' — competências do plano fixadas pelo concedente; nulas = pela vigência. */
  competenciaInicial: string | null;
  competenciaFinal: string | null;
  periodicidade: Periodicidade;
  status: StatusAjuste;

  // Previsão por fontes de recursos
  previsaoFederal: number | null;
  previsaoEstadual: number | null;
  previsaoMunicipal: number | null;

  /**
   * Fontes de recurso previstas — códigos da tabela do TCESP.
   * São elas que o lançamento de pagamento pode escolher.
   */
  fontesRecurso: number[];
  /** Contas bancárias do ajuste, oferecidas no pagamento. */
  contasBancarias: ContaBancariaAjuste[];

  // Responsável pelo ajuste e sua vigência
  responsavelNome: string | null;
  responsavelCpf: string | null; // só dígitos
  responsavelDataNascimento: string | null; // 'YYYY-MM-DD'
  responsavelCep: string | null; // só dígitos
  responsavelLogradouro: string | null;
  responsavelNumero: string | null;
  responsavelComplemento: string | null;
  responsavelBairro: string | null;
  responsavelCidade: string | null;
  responsavelUf: string | null;
  responsavelEmail: string | null;
  responsavelTelefone: string | null; // só dígitos
  responsavelCargo: string | null;
  responsavelDataEntrada: string | null;
  responsavelDataSaida: string | null;

  /** Metadados do Termo de Ciência — o PDF é lido à parte, sob demanda. */
  termoCienciaArquivoNome: string | null;
  termoCienciaArquivoTamanho: number | null;
  /** O instrumento assinado em si — metadados; o binário nunca sai no select. */
  ajusteAssinadoArquivoNome: string | null;
  ajusteAssinadoArquivoTamanho: number | null;

  // Publicação do ajuste
  publicacaoLocal: string | null;
  publicacaoLink: string | null;
  publicacaoData: string | null;

  criadoEm: Date;
  atualizadoEm: Date;
}
