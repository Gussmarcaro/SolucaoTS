import {
  TIPOS_DOCUMENTO_FISCAL,
  TIPOS_RETENCAO,
  type TipoDocumentoFiscal,
  type TipoRetencao,
} from '@/core/documentoFiscal/DocumentoFiscal';
import type { ArquivoPdf } from '@/core/entidade/complementos';
import type { DocumentoFiscal } from '@/core/documentoFiscal/DocumentoFiscal';
import type { IDocumentoFiscalRepository } from './IDocumentoFiscalRepository';
import type { IPrestacaoRepository } from '@/application/prestacao/IPrestacaoRepository';
import type { DadosDocumentoFiscal, DocumentoFiscalDTO } from './dtos';
import { BusinessError, ConflictError, NotFoundError } from '@/shared/errors';
import { apenasDigitos, isDocumentoValido } from '@/shared/validators/documento';
import { parseDataISO, paraDataISO } from '@/shared/datas';
import type { IRateioRepository } from '@/application/rateio/IRateioRepository';
import type { IPlanoAplicacaoRepository } from '@/application/planoAplicacao/IPlanoAplicacaoRepository';
import { calcularRateio } from '@/core/rateio/Rateio';
import type { IContratoRepository } from '@/application/contrato/IContratoRepository';

function num(v: unknown): number | null {
  if (v === undefined || v === null || v === '') return null;
  const n = typeof v === 'string' ? Number(v) : (v as number);
  return Number.isFinite(n) ? n : null;
}

function validar(input: DocumentoFiscalDTO): DadosDocumentoFiscal {
  const numero = input.numero?.trim() ?? '';
  const tipo = input.credorTipoDoc;
  const credorNumeroDoc =
    tipo === 'RNE' ? (input.credorNumeroDoc?.trim() ?? '') : apenasDigitos(input.credorNumeroDoc);
  const credorNome = input.credorNome?.trim() || null;
  const descricao = input.descricao?.trim() ?? '';

  if (!numero) throw new BusinessError('Informe o número do documento fiscal.');

  /*
   * A folha de pagamento não tem credor, e é a única despesa que não tem.
   *
   * Ela não é documento fiscal: a norma manda transmiti-la **só** no bloco
   * Pagamentos, com número 9999. Aqui dentro ela continua sendo despesa —
   * entra no plano, nos relatórios e na conciliação —, e o número ("Folha
   * Abril/2026") é identificação interna, não vai ao Tribunal.
   *
   * Exigir CPF/CNPJ dela obrigava a inventar um credor, e o que se inventa é
   * o da própria entidade: foi assim que a folha virou documento fiscal com
   * a entidade como fornecedora de si mesma.
   */
  const folhaPagamento = input.folhaPagamento === true;

  if (!folhaPagamento) {
    if (tipo !== 'CPF' && tipo !== 'CNPJ' && tipo !== 'RNE')
      throw new BusinessError('Tipo de documento do credor inválido.');
    if (tipo === 'RNE') {
      if (!credorNumeroDoc) throw new BusinessError('Informe o RNE do credor.');
      if (!credorNome) throw new BusinessError('Para RNE, informe o nome do credor.');
    } else if (!isDocumentoValido(credorNumeroDoc, tipo)) {
      throw new BusinessError(`${tipo} do credor inválido.`);
    }
  }
  if (!descricao) throw new BusinessError('Informe a descrição.');

  let dataEmissao: Date;
  try {
    dataEmissao = parseDataISO(input.dataEmissao);
  } catch {
    throw new BusinessError('Data de emissão inválida.');
  }

  /*
   * O vencimento — o que dirige o Contas a Pagar.
   *
   * **Ausente preserva, vazio apaga.** Há mais de um formulário que grava a
   * nota (a Despesa da Execução e a aba da prestação), e nem todos mostram o
   * campo: um formulário que não o conhece não pode apagá-lo ao salvar outra
   * coisa. Por isso `undefined` passa adiante e o Prisma não toca na coluna.
   *
   * Vencer antes de ser emitida não existe — é data digitada trocada, e
   * aceitá-la faria a nota nascer "vencida" no relatório.
   */
  let dataVencimento: Date | null | undefined;
  if (input.dataVencimento === undefined) dataVencimento = undefined;
  else if (!input.dataVencimento) dataVencimento = null;
  else {
    try {
      dataVencimento = parseDataISO(input.dataVencimento);
    } catch {
      throw new BusinessError('Data de vencimento inválida.');
    }
    if (dataVencimento < dataEmissao)
      throw new BusinessError('A data de vencimento não pode ser anterior à data de emissão.');
  }

  const valorBruto = num(input.valorBruto);
  if (valorBruto == null || valorBruto <= 0) throw new BusinessError('Valor bruto inválido.');
  const encargosInformados = num(input.valorEncargos) ?? 0;
  /*
   * As retenções, e a relação delas com o total.
   *
   * Uma nota de serviço costuma reter IRRF, PIS, COFINS e CSLL ao mesmo tempo.
   * O detalhamento é nosso — o TCESP recebe só o total, em `valor_encargos` —,
   * mas é ele que permite recolher cada tributo na guia certa.
   *
   * **Quando a quebra vem, ela manda:** `valorEncargos` passa a ser a soma, e
   * não o que o cliente disser. Aceitar os dois independentes deixaria a nota
   * afirmar que reteve 900 e detalhar 850, e nada acusaria — a guia sairia por
   * um número e o Tribunal receberia outro.
   */
  const retencoes = (Array.isArray(input.retencoes) ? input.retencoes : [])
    .map((r) => ({ tipo: (r.tipo ?? '').trim(), valor: num(r.valor) ?? 0 }))
    .filter((r) => r.tipo || r.valor);

  const vistos = new Set<string>();
  for (const r of retencoes) {
    if (!TIPOS_RETENCAO.includes(r.tipo as TipoRetencao))
      throw new BusinessError(`Tipo de retenção inválido: ${r.tipo || '(vazio)'}.`);
    if (r.valor <= 0) throw new BusinessError(`A retenção de ${r.tipo} deve ser maior que zero.`);
    // O mesmo tributo duas vezes não é retenção nova: é a mesma com o valor
    // partido, e partida ela não fecha com a guia.
    if (vistos.has(r.tipo)) throw new BusinessError(`${r.tipo} aparece mais de uma vez.`);
    vistos.add(r.tipo);
  }

  const valorEncargos = retencoes.length
    ? Math.round(retencoes.reduce((s, r) => s + r.valor, 0) * 100) / 100
    : encargosInformados;

  if (valorEncargos < 0) throw new BusinessError('Valor de encargos não pode ser negativo.');
  if (valorEncargos >= valorBruto)
    throw new BusinessError(
      retencoes.length
        ? 'A soma das retenções deve ser menor que o valor bruto.'
        : 'Os encargos devem ser menores que o valor bruto.',
    );

  /*
   * O campo antigo continua preenchido quando há exatamente **uma** retenção.
   *
   * Não é redundância inútil: relatório, grade e a guia das notas antigas ainda
   * o leem, e zerá-lo agora esconderia retenção que hoje aparece. Com duas ou
   * mais, não há um tipo que represente o conjunto — e mentir ali seria pior
   * que deixar nulo.
   */
  const retencao =
    retencoes.length === 1 ? retencoes[0].tipo : retencoes.length ? null : input.retencaoTipo?.trim() || null;
  if (retencao !== null && !TIPOS_RETENCAO.includes(retencao as TipoRetencao))
    throw new BusinessError('Tipo de retenção inválido.');

  // Espécie do documento: opcional, e conferida contra a lista fechada.
  // Opcional porque não é dado que o TCESP cobre e os documentos gravados antes
  // deste campo não têm nenhuma — exigi-la obrigaria a reeditar todos eles.
  const tipoDoc = input.tipoDocumento?.trim() || null;
  if (tipoDoc !== null && !TIPOS_DOCUMENTO_FISCAL.includes(tipoDoc as TipoDocumentoFiscal))
    throw new BusinessError('Tipo do documento fiscal inválido.');

  const categoriaDespesaTipo = num(input.categoriaDespesaTipo);
  if (categoriaDespesaTipo == null || categoriaDespesaTipo <= 0)
    throw new BusinessError('Informe a categoria de despesa.');

  const rateioProveniente = !!input.rateioProveniente;
  const rateioPercentual = rateioProveniente ? num(input.rateioPercentual) : null;
  const rateioEscolhido = rateioProveniente && !!input.rateioId?.trim();
  // Com um rateio escolhido, o percentual não vem da tela — `aplicarRateio` o
  // calcula do quadro. Exigi-lo aqui obrigaria o cliente a mandar um número que
  // o servidor vai descartar, e um número que ele mande errado passaria a
  // parecer aceito.
  if (rateioProveniente && !rateioEscolhido && (rateioPercentual == null || rateioPercentual <= 0 || rateioPercentual > 100))
    throw new BusinessError('Percentual de rateio inválido (0–100).');

  return {
    /*
     * A parceria da despesa — e **nula quando ela é rateada**.
     *
     * A rateada é de vários ajustes ao mesmo tempo, e quem diz de quais é o
     * quadro do rateio. Gravar um deles aqui escolheria arbitrariamente um dono
     * para uma despesa que não tem dono único, e a listagem por ajuste passaria
     * a mostrá-la só para o sorteado.
     */
    ajusteId: rateioProveniente ? null : input.ajusteId?.trim() || null,
    numero,
    folhaPagamento,
    /*
     * A folha não tem credor, e o que se grava é a **ausência** dele.
     *
     * `credorNumeroDoc` vazio é a verdade: não há CPF nem CNPJ. O
     * `credorTipoDoc` continua obrigatório na coluna e fica com um valor
     * inerte — nada o lê na folha, e o montador nem chega perto dela, porque
     * ela é excluída do bloco `documentos_fiscais`.
     *
     * Isto também mantém a chave de duplicidade útil: duas folhas com o mesmo
     * número no mesmo órgão continuam colidindo, que é o certo.
     */
    credorTipoDoc: folhaPagamento ? "CNPJ" : tipo,
    credorNumeroDoc: folhaPagamento ? "" : credorNumeroDoc,
    // Na folha, o nome descreve o que a despesa é: a grade mostra esta
    // coluna, e deixá-la vazia faria a linha parecer cadastro incompleto.
    credorNome: folhaPagamento ? (credorNome ?? 'Folha de pagamento') : credorNome,
    contratoNumero: input.contratoNumero?.trim() || null,
    contratoFirmadoId: input.contratoFirmadoId?.trim() || null,
    contratoId: input.contratoId?.trim() || null,
    descricao,
    dataEmissao,
    dataVencimento,
    estadoEmissor: num(input.estadoEmissor),
    valorBruto,
    valorEncargos,
    retencoes: retencoes.map((r) => ({ tipo: r.tipo as TipoRetencao, valor: r.valor })),
    retencaoTipo: retencao as TipoRetencao | null,
    tipoDocumento: tipoDoc as TipoDocumentoFiscal | null,
    categoriaDespesaTipo,
    // Rubrica da proposta: texto livre vindo do plano do ajuste. Não se valida
    // contra o plano aqui — ele é reimportável, e barrar uma rubrica que existia
    // no momento do lançamento tornaria o documento antigo ineditável.
    propostaCategoria: input.propostaCategoria?.trim() || null,
    propostaSubcategoria: input.propostaSubcategoria?.trim() || null,
    rateioProveniente,
    rateioId: rateioProveniente ? input.rateioId?.trim() || null : null,
    rateioPercentual,
  };
}

export class DocumentoFiscalUseCases {
  constructor(
    private readonly repo: IDocumentoFiscalRepository,
    private readonly prestacoes: IPrestacaoRepository,
    /** Para calcular o percentual do rateio — ver `aplicarRateio`. */
    private readonly rateios?: IRateioRepository,
    /** Para conferir a categoria contra o Plano de Aplicação do ajuste. */
    private readonly planos?: IPlanoAplicacaoRepository,
    /** Para conferir o contrato escolhido — ver conferirContrato. */
    private readonly contratos?: IContratoRepository,
  ) {}

  /**
   * O contrato escolhido existe, está ativo e é deste órgão?
   *
   * O id chega do cliente, e a chave estrangeira do banco não sabe de órgãos:
   * ela aceitaria alegremente o contrato de outro cliente. Quem responde é a
   * consulta, porque a extension de tenant já recorta — contrato de outro órgão
   * simplesmente "não existe".
   *
   * **Credor divergente é aviso, não bloqueio.** Nota de um credor apontando
   * contrato de outro quase sempre é engano, mas "quase" é o problema: cessão,
   * sucessão e subcontratação existem, e recusar a gravação obrigaria o usuário
   * a mentir num campo para registrar o que de fato aconteceu. A divergência é
   * mostrada na tela, onde ele decide.
   */
  private async conferirContrato(contratoFirmadoId: string | null) {
    if (!contratoFirmadoId || !this.contratos) return;
    const contrato = await this.contratos.buscarPorId(contratoFirmadoId);
    if (!contrato) throw new BusinessError('Contrato não encontrado no cadastro deste órgão.');
    if (!contrato.ativo)
      throw new BusinessError(
        `O contrato ${contrato.numero} está inativo — reative-o no cadastro ou escolha outro.`,
      );
  }

  /**
   * A despesa tem de estar prevista no Plano de Aplicação.
   *
   * A regra é do negócio, não nossa: o plano do ajuste é enviado ao Audesp nos
   * primeiros dias, com as Categorias de Despesa AUDESP, e a prestação precisa
   * trazer as **mesmas** despesas. Nota fora do plano é execução de algo que o
   * órgão não autorizou — e o erro só apareceria na análise do Tribunal, um ano
   * depois de o dinheiro ter saído.
   *
   * **Só vale quando o plano declara categorias.** Plano importado antes deste
   * campo não tem nenhuma, e aí a conferência é impossível: barrar tudo
   * trancaria o lançamento de quem já tem plano cadastrado, para proteger de um
   * erro que não se sabe se existe. É o mesmo critério das fontes de recurso e
   * das contas bancárias do ajuste.
   */
  private async conferirNoPlano(prestacaoId: string, categoria: number) {
    if (!this.planos) return;
    const prestacao = await this.prestacoes.buscarPorId(prestacaoId);
    if (!prestacao) return;

    const previstas = await this.planos.categoriasDoAjuste(prestacao.ajusteId);
    if (!previstas.length) return;

    if (!previstas.includes(categoria))
      throw new BusinessError(
        'Esta Categoria de Despesa AUDESP não está no Plano de Aplicação do ajuste. ' +
          'A entidade só pode executar as despesas previstas no plano — inclua a categoria no ' +
          'plano (e no termo aditivo, se for o caso) antes de lançar a nota.',
      );
  }

  /**
   * Substitui o percentual pelo que o rateio escolhido determina.
   *
   * O percentual **não vem da tela**: vem do rateio, para o ajuste desta
   * prestação. Aceitar o número do cliente permitiria gravar 30% num ajuste que
   * o rateio diz ser 10%, e nada acusaria.
   *
   * O valor gravado é uma **fotografia**: editar o rateio depois não mexe em
   * nota já lançada — a prestação é registro histórico.
   */
  private async aplicarRateio(prestacaoId: string, dados: DadosDocumentoFiscal) {
    if (!dados.rateioProveniente || !dados.rateioId) return;
    if (!this.rateios) return;

    const rateio = await this.rateios.buscarPorId(dados.rateioId);
    if (!rateio) throw new BusinessError('Rateio não encontrado.');
    if (!rateio.ativo) throw new BusinessError('Este rateio está inativo.');

    // Vigência: o rateio precisa valer na data de emissão da nota. É para isto
    // que o Período Adotado do cadastro existe.
    const emissao = paraDataISO(dados.dataEmissao);
    if (emissao < rateio.vigenciaInicio || emissao > rateio.vigenciaFim)
      throw new BusinessError(
        `O rateio "${rateio.titulo}" vale de ${rateio.vigenciaInicio} a ${rateio.vigenciaFim}, e a nota é de ${emissao}.`,
      );

    const prestacao = await this.prestacoes.buscarPorId(prestacaoId);
    if (!prestacao) throw new NotFoundError('Prestação não encontrada.');

    const participante = rateio.participantes.find((p) => p.ajusteId === prestacao.ajusteId);
    if (!participante)
      throw new BusinessError(
        `O ajuste desta prestação não participa do rateio "${rateio.titulo}". ` +
          'Inclua-o no quadro do rateio ou escolha outro método.',
      );

    const { linhas } = calcularRateio(
      rateio.participantes.map((p) => ({ ajusteId: p.ajusteId, base: p.base })),
    );
    dados.rateioPercentual =
      linhas.find((l) => l.ajusteId === prestacao.ajusteId)?.percentualExibido ?? 0;
  }

  private async garantirPrestacao(prestacaoId: string) {
    if (!(await this.prestacoes.buscarPorId(prestacaoId)))
      throw new NotFoundError('Prestação não encontrada.');
  }

  private async garantirDocNaPrestacao(prestacaoId: string, id: string): Promise<DocumentoFiscal> {
    const doc = await this.repo.buscarPorId(id);
    if (!doc || doc.prestacaoId !== prestacaoId)
      throw new NotFoundError('Documento fiscal não encontrado.');
    return doc;
  }

  private async checarDuplicado(prestacaoId: string, d: DadosDocumentoFiscal, ignorarId?: string) {
    const dup = await this.repo.buscarDuplicado(prestacaoId, d.numero, d.credorTipoDoc, d.credorNumeroDoc);
    if (dup && dup.id !== ignorarId)
      throw new ConflictError(
        'Já existe um documento fiscal com este número e credor.',
        'DOC_FISCAL_DUPLICADO',
      );
  }

  // ---------------------------------------------------------------------------
  // Escopo do órgão — Execução → Financeiro → Despesas
  //
  // A nota é lançada aqui, quando a despesa acontece, e não dentro de uma
  // prestação. A prestação depois se apropria dela (`PrestacaoDocumentoFiscal`).
  //
  // O rateio **não** é resolvido neste escopo, e é a diferença que importa: o
  // percentual depende do ajuste, e aqui ainda não se sabe qual. A nota guarda
  // o método escolhido; o percentual é calculado quando uma prestação a
  // apropria, para o ajuste dela. É o que permite a mesma conta de luz servir a
  // cinco ajustes com cinco percentuais, sem ser digitada cinco vezes.
  // ---------------------------------------------------------------------------

  async listarDoOrgao(ajusteId?: string): Promise<DocumentoFiscal[]> {
    return this.repo.listarDoOrgao(ajusteId);
  }

  async criarNoOrgao(input: DocumentoFiscalDTO): Promise<DocumentoFiscal> {
    const dados = validar(input);
    await this.conferirContrato(dados.contratoFirmadoId);
    await this.checarDuplicadoNoOrgao(dados);
    return this.repo.criarNoOrgao(dados);
  }

  async atualizarNoOrgao(id: string, input: DocumentoFiscalDTO): Promise<DocumentoFiscal> {
    await this.garantirDoOrgao(id);
    const dados = validar(input);
    await this.conferirContrato(dados.contratoFirmadoId);
    await this.checarDuplicadoNoOrgao(dados, id);
    return this.repo.atualizar(id, dados);
  }

  async excluirDoOrgao(id: string): Promise<void> {
    await this.garantirDoOrgao(id);
    await this.repo.excluir(id);
  }

  /**
   * A nota existe e é deste órgão?
   *
   * A conferência é a busca em si: a extension de tenant já recorta, então uma
   * nota de outro órgão simplesmente "não existe" — que é também a resposta
   * certa do ponto de vista de não revelar o que há do outro lado.
   *
   * **Público de propósito.** Os anexos são filhos da nota, e o recorte por
   * órgão alcança só as raízes: quem cuida deles precisa fazer esta pergunta
   * antes de tocar em qualquer arquivo.
   */
  async garantirDoOrgao(id: string): Promise<DocumentoFiscal> {
    const doc = await this.repo.buscarPorId(id);
    if (!doc) throw new NotFoundError('Documento fiscal não encontrado.');
    return doc;
  }

  private async checarDuplicadoNoOrgao(d: DadosDocumentoFiscal, ignorarId?: string) {
    const dup = await this.repo.buscarDuplicadoNoOrgao(d.numero, d.credorTipoDoc, d.credorNumeroDoc);
    if (dup && dup.id !== ignorarId)
      throw new ConflictError(
        `Já existe um documento fiscal nº ${d.numero} deste credor.`,
        'DOC_FISCAL_DUPLICADO',
      );
  }

  // ---------------------------------------------------------------------------
  // Apropriação — a prestação escolhe quais notas do órgão entram nela
  // ---------------------------------------------------------------------------

  /** As notas já apropriadas, com o percentual e o valor de cada uma. */
  async listarApropriados(prestacaoId: string) {
    await this.garantirPrestacao(prestacaoId);
    return this.repo.listarApropriados(prestacaoId);
  }

  /** As notas do órgão, no exercício, que esta prestação ainda não apropriou. */
  async listarCandidatos(prestacaoId: string) {
    const prestacao = await this.prestacoes.buscarPorId(prestacaoId);
    if (!prestacao) throw new NotFoundError('Prestação não encontrada.');
    return this.repo.listarCandidatos(prestacaoId, prestacao.ano);
  }

  /**
   * Inclui a nota nesta prestação.
   *
   * É aqui que o rateio vira percentual — e só aqui ele **pode** virar: o
   * percentual depende do ajuste, e o ajuste só se conhece quando uma prestação
   * se apropria da nota. No lançamento, em Financeiro → Despesas, guarda-se o
   * método; o número sai deste momento.
   *
   * Duas conferências acontecem juntas, e as duas são a regra do negócio:
   *
   * - **a categoria tem de estar no Plano de Aplicação** — a entidade só executa
   *   o que foi pactuado, e o plano vai ao Audesp nos primeiros dias;
   * - **o ajuste tem de participar do rateio** — rateio que não inclui este
   *   ajuste não se aplica a esta despesa. Apropriar com 0% subestimaria o
   *   gasto em silêncio, que é pior que recusar.
   */
  async apropriar(prestacaoId: string, documentoFiscalId: string, contratoId?: string | null) {
    const prestacao = await this.prestacoes.buscarPorId(prestacaoId);
    if (!prestacao) throw new NotFoundError('Prestação não encontrada.');

    const doc = await this.repo.buscarPorId(documentoFiscalId);
    if (!doc) throw new NotFoundError('Documento fiscal não encontrado.');

    await this.conferirNoPlano(prestacaoId, doc.categoriaDespesaTipo);

    const percentual = await this.percentualDoRateio(doc, prestacao.ajusteId);
    await this.repo.apropriar(prestacaoId, documentoFiscalId, {
      percentual,
      contratoId: contratoId?.trim() || null,
    });
  }

  async desapropriar(prestacaoId: string, documentoFiscalId: string) {
    await this.garantirPrestacao(prestacaoId);
    await this.repo.desapropriar(prestacaoId, documentoFiscalId);
  }

  /**
   * Quanto desta nota cabe a este ajuste.
   *
   * Sem rateio, a nota inteira: 100. Com rateio, o que o quadro determina — e
   * nunca o que o cliente mandar, que permitiria gravar 30% num ajuste que o
   * rateio diz ser 10%.
   */
  private async percentualDoRateio(doc: DocumentoFiscal, ajusteId: string): Promise<number> {
    if (!doc.rateioProveniente || !doc.rateioId || !this.rateios) return 100;

    const rateio = await this.rateios.buscarPorId(doc.rateioId);
    if (!rateio) throw new BusinessError('O rateio desta nota não foi encontrado.');

    const participante = rateio.participantes.find((p) => p.ajusteId === ajusteId);
    if (!participante)
      throw new BusinessError(
        `O ajuste desta prestação não participa do rateio "${rateio.titulo}". ` +
          'Inclua-o no quadro do rateio, ou escolha outro método na nota.',
      );

    const { linhas } = calcularRateio(
      rateio.participantes.map((p) => ({ ajusteId: p.ajusteId, base: p.base })),
    );
    return linhas.find((l) => l.ajusteId === ajusteId)?.percentualExibido ?? 0;
  }

  async listar(prestacaoId: string): Promise<DocumentoFiscal[]> {
    await this.garantirPrestacao(prestacaoId);
    return this.repo.listarPorPrestacao(prestacaoId);
  }

  async criar(prestacaoId: string, input: DocumentoFiscalDTO): Promise<DocumentoFiscal> {
    await this.garantirPrestacao(prestacaoId);
    const dados = validar(input);
    await this.conferirNoPlano(prestacaoId, dados.categoriaDespesaTipo);
    await this.aplicarRateio(prestacaoId, dados);
    await this.checarDuplicado(prestacaoId, dados);
    return this.repo.criar(prestacaoId, dados);
  }

  async atualizar(prestacaoId: string, id: string, input: DocumentoFiscalDTO): Promise<DocumentoFiscal> {
    await this.garantirDocNaPrestacao(prestacaoId, id);
    const dados = validar(input);
    await this.conferirNoPlano(prestacaoId, dados.categoriaDespesaTipo);
    await this.aplicarRateio(prestacaoId, dados);
    await this.checarDuplicado(prestacaoId, dados, id);
    return this.repo.atualizar(id, dados);
  }

  async excluir(prestacaoId: string, id: string): Promise<void> {
    await this.garantirDocNaPrestacao(prestacaoId, id);
    await this.repo.excluir(id);
  }

  /**
   * Anexa a digitalização da nota.
   *
   * Enviar de novo **substitui** o anterior: um documento fiscal tem uma nota,
   * e guardar versões antigas sem tela que as mostre seria peso morto no banco.
   */
  async anexarArquivo(
    prestacaoId: string,
    id: string,
    arquivo: ArquivoPdf,
  ): Promise<DocumentoFiscal> {
    await this.garantirDocNaPrestacao(prestacaoId, id);
    if (!arquivo.tamanho) throw new BusinessError('O arquivo enviado está vazio.');
    return this.repo.salvarArquivo(id, arquivo);
  }

  async removerArquivo(prestacaoId: string, id: string): Promise<DocumentoFiscal> {
    await this.garantirDocNaPrestacao(prestacaoId, id);
    return this.repo.salvarArquivo(id, null);
  }

  /**
   * Conteúdo do anexo, para download.
   *
   * Passa pelo `garantirDocNaPrestacao` como todo o resto: sem isso, um id de
   * documento de outro órgão baixaria a nota dele — o recorte por tenant chega
   * aqui pela prestação, não pelo id do arquivo.
   */
  async obterArquivo(prestacaoId: string, id: string): Promise<ArquivoPdf> {
    await this.garantirDocNaPrestacao(prestacaoId, id);
    const arquivo = await this.repo.obterArquivo(id);
    if (!arquivo) throw new NotFoundError('Este documento fiscal não tem arquivo anexado.');
    return arquivo;
  }
}
