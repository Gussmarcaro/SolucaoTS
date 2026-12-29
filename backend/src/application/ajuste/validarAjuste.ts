import { BusinessError } from '@/shared/errors';
import { explicarFontesSemConta, fontesSemConta } from '@/core/ajuste/fontesSemConta';
import { FONTE_RECURSO_CODIGOS } from '@/core/dominio/tabelasFaseV';
import { parseDataISO } from '@/shared/datas';
import { apenasDigitos, isCPFValido } from '@/shared/validators/documento';
import type { CriarAjusteDTO, DadosAjuste } from './dtos';
import type { Periodicidade, StatusAjuste, TipoAjuste } from '@/core/ajuste/Ajuste';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const TIPOS: TipoAjuste[] = [
  'CONTRATO_GESTAO',
  'CONVENIO',
  'TERMO_COLABORACAO',
  'TERMO_FOMENTO',
  'TERMO_PARCERIA',
];
const PERIODICIDADES: Periodicidade[] = ['ANUAL', 'QUADRIMESTRAL'];
const STATUS: StatusAjuste[] = ['EM_ELABORACAO', 'ENVIADO'];

/** Normaliza e valida os dados do ajuste (reutilizado em criar/atualizar). */
export function normalizarEValidarAjuste(input: CriarAjusteDTO): DadosAjuste {
  const entidadeBeneficiariaId = input.entidadeBeneficiariaId?.trim() ?? '';
  const codigoAjuste = input.codigoAjuste?.trim() ?? '';
  const objeto = input.objeto?.trim() ?? '';
  const descricaoResumida = input.descricaoResumida?.trim() || null;

  // Espelha o VarChar(80) do schema: cortar no banco viraria erro genérico.
  if (descricaoResumida && descricaoResumida.length > 80)
    throw new BusinessError('A descrição resumida deve ter no máximo 80 caracteres.');

  if (!entidadeBeneficiariaId) throw new BusinessError('Selecione a entidade beneficiária.');
  if (!TIPOS.includes(input.tipoAjuste)) throw new BusinessError('Tipo de ajuste inválido.');
  if (!codigoAjuste) throw new BusinessError('Informe o código do ajuste (TCESP).');
  if (!objeto) throw new BusinessError('Informe o objeto do ajuste.');
  if (!PERIODICIDADES.includes(input.periodicidade))
    throw new BusinessError('Periodicidade inválida.');

  const status = input.status ?? 'EM_ELABORACAO';
  if (!STATUS.includes(status)) throw new BusinessError('Situação inválida.');

  let dataAssinatura: Date;
  try {
    dataAssinatura = parseDataISO(input.dataAssinatura);
  } catch {
    throw new BusinessError('Data de assinatura inválida.');
  }

  let vigenciaInicial: Date | null = null;
  if (input.vigenciaInicial) {
    try {
      vigenciaInicial = parseDataISO(input.vigenciaInicial);
    } catch {
      throw new BusinessError('Início de vigência inválido.');
    }
  }

  let vigenciaFinal: Date | null = null;
  if (input.vigenciaFinal) {
    try {
      vigenciaFinal = parseDataISO(input.vigenciaFinal);
    } catch {
      throw new BusinessError('Fim de vigência inválido.');
    }
    if (vigenciaInicial && vigenciaFinal < vigenciaInicial)
      throw new BusinessError('O fim da vigência não pode ser anterior ao início.');
  }

  /*
   * Competências do plano fixadas pelo concedente (Catanduva: jan–dez), no
   * lugar das derivadas da vigência. As duas ou nenhuma: uma ponta só não diz
   * onde o plano termina, e a tela não teria o que mostrar.
   */
  const competencia = (v: unknown, nome: string): string | null => {
    const t = typeof v === 'string' ? v.trim() : '';
    if (!t) return null;
    const m = /^(\d{4})-(\d{2})$/.exec(t);
    if (!m || Number(m[2]) < 1 || Number(m[2]) > 12)
      throw new BusinessError(`${nome} do plano inválida: use mês/ano.`);
    return t;
  };
  const competenciaInicial = competencia(input.competenciaInicial, 'Competência inicial');
  const competenciaFinal = competencia(input.competenciaFinal, 'Competência final');
  if (!!competenciaInicial !== !!competenciaFinal)
    throw new BusinessError('Informe as duas competências do plano (inicial e final), ou nenhuma.');
  if (competenciaInicial && competenciaFinal && competenciaFinal < competenciaInicial)
    throw new BusinessError('A competência final do plano é anterior à inicial.');

  const valor =
    typeof input.valorGlobal === 'string' ? Number(input.valorGlobal) : input.valorGlobal;
  if (!Number.isFinite(valor) || valor < 0) throw new BusinessError('Valor global inválido.');

  // ---- Previsão por fontes de recursos ----
  const previsao = (v: number | string | null | undefined, esfera: string): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'string' ? Number(v) : v;
    if (!Number.isFinite(n) || n < 0) throw new BusinessError(`Previsão ${esfera} inválida.`);
    return n;
  };
  /*
   * Fontes de recurso — **obrigatórias**, e é aí que está o ganho.
   *
   * A tabela do TCESP tem 16 fontes, e o pagamento aceita qualquer uma delas:
   * fonte errada não é recusada pelo schema, porque o código existe. O erro só
   * apareceria na análise do Tribunal, depois de transmitido. Declarando as
   * fontes no ajuste, o lançamento passa a escolher entre as que fazem sentido.
   */
  const fontesRecurso = [
    ...new Set(
      (Array.isArray(input.fontesRecurso) ? input.fontesRecurso : []).map((f) => Number(f)),
    ),
  ];
  // Conferido contra a tabela oficial, não só contra "é número": código fora
  // dela seria rejeitado no envio, e o erro apareceria só na transmissão.
  const fora = fontesRecurso.filter((f) => !FONTE_RECURSO_CODIGOS.has(f));
  if (fora.length) throw new BusinessError(`Fonte de recurso inexistente: ${fora.join(', ')}.`);
  if (fontesRecurso.length === 0)
    throw new BusinessError('Informe ao menos uma fonte de recurso do ajuste.');

  // Contas bancárias: opcionais. Restringir o pagamento só faz sentido quando
  // há contas cadastradas — exigi-las trancaria o ajuste de quem ainda não as
  // tem, e o pagamento continua aceitando digitação nesse caso.
  const contasBancarias = (Array.isArray(input.contasBancarias) ? input.contasBancarias : []).map(
    (c) => {
      const banco = Number(c.banco);
      const agencia = Number(c.agencia);
      const conta = String(c.conta ?? '').trim();
      if (!Number.isInteger(banco) || banco <= 0)
        throw new BusinessError('Conta bancária: informe o banco.');
      if (!Number.isInteger(agencia) || agencia <= 0)
        throw new BusinessError('Conta bancária: informe a agência.');
      if (!conta) throw new BusinessError('Conta bancária: informe o número da conta.');
      const tipo = c.contaTipo === undefined || c.contaTipo === null || c.contaTipo === '' ? null : Number(c.contaTipo);
      if (tipo !== null && (!Number.isInteger(tipo) || tipo <= 0))
        throw new BusinessError('Conta bancária: tipo inválido.');

      /*
       * A fonte de recurso da conta.
       *
       * O recurso é alocado por fonte, e cada fonte tem a sua conta específica.
       * Sem esta ligação, o ajuste diz quais fontes existem e quais contas
       * existem, mas não em qual conta entra o dinheiro de cada uma — e o
       * pagamento pode sair da conta de uma fonte lançado noutra, sem que nada
       * acuse.
       *
       * Exigida em toda conta, inclusive nas cadastradas antes desta regra: o
       * ajuste antigo pede a fonte na primeira edição. É a decisão de não
       * conviver com cadastro meio preenchido, que ninguém volta para terminar.
       */
      const fonte =
        c.fonteRecursoTipo === undefined || c.fonteRecursoTipo === null || c.fonteRecursoTipo === ''
          ? null
          : Number(c.fonteRecursoTipo);
      if (fonte === null)
        throw new BusinessError(
          `Conta bancária ${conta}: informe a fonte de recurso que entra nela.`,
        );
      if (!Number.isInteger(fonte) || fonte <= 0)
        throw new BusinessError(`Conta bancária ${conta}: fonte de recurso inválida.`);
      // A fonte da conta tem de estar entre as declaradas no ajuste. Apontar
      // para uma fonte que o ajuste não prevê é dizer que entra dinheiro de
      // onde não foi previsto — e acontece sozinho ao remover a fonte da lista
      // de cima sem olhar as contas embaixo.
      if (!fontesRecurso.includes(fonte))
        throw new BusinessError(
          `Conta bancária ${conta}: a fonte de recurso informada não está entre as fontes do ajuste.`,
        );

      return {
        // De qual conta do cadastro do órgão esta veio. Os campos soltos
        // continuam sendo a fotografia do ajuste: renomear a conta no
        // cadastro não reescreve o que o ajuste declarou.
        contaBancariaId: String(c.contaBancariaId ?? '').trim() || null,
        banco,
        agencia,
        conta,
        contaTipo: tipo,
        fonteRecursoTipo: fonte,
        apelido: c.apelido?.trim() || null,
      };
    },
  );

  /*
   * Toda fonte precisa de conta — o sentido que faltava.
   *
   * A checagem acima garante que **toda conta** aponta para uma fonte prevista.
   * Esta garante o contrário: que **toda fonte** tem onde receber. Sem ela dava
   * para declarar três fontes e cadastrar conta só para uma, e o ajuste passava
   * inteiro — com duas fontes sem conta em que o dinheiro entraria.
   */
  {
    const semConta = fontesSemConta(fontesRecurso, contasBancarias);
    if (semConta.length) throw new BusinessError(explicarFontesSemConta(semConta));
  }

  /*
   * O tipo faz parte da identidade da conta.
   *
   * Conta corrente e aplicação da **mesma** conta compartilham banco, agência e
   * número — é o arranjo comum: o saldo fica parte na corrente, parte aplicado.
   * Sem o tipo na chave, declarar as duas era recusado, e o ajuste não
   * conseguia descrever a conta que o órgão de fato tem.
   *
   * Não é interpretação nossa: `disponibilidades.saldos` do schema oficial
   * exige `conta_tipo` em cada saldo e é único por `conta+tipo` — o Tribunal
   * já espera o mesmo número aparecendo nos dois tipos.
   */
  const mesmaConta = (a: (typeof contasBancarias)[number], b: (typeof contasBancarias)[number]) =>
    a.banco === b.banco && a.agencia === b.agencia && a.conta === b.conta;

  const repetida = contasBancarias.find(
    (c, i) => contasBancarias.findIndex((o) => mesmaConta(o, c) && o.contaTipo === c.contaTipo) !== i,
  );
  if (repetida)
    throw new BusinessError(
      `A conta ${repetida.conta} (agência ${repetida.agencia}) aparece duas vezes com o mesmo tipo. ` +
        'Se forem a corrente e a aplicação, informe o tipo de cada uma.',
    );

  const previsaoFederal = previsao(input.previsaoFederal, 'federal');
  const previsaoEstadual = previsao(input.previsaoEstadual, 'estadual');
  const previsaoMunicipal = previsao(input.previsaoMunicipal, 'municipal');

  // ---- Responsável ----
  const responsavelCpf = input.responsavelCpf ? apenasDigitos(input.responsavelCpf) : null;
  if (responsavelCpf && !isCPFValido(responsavelCpf))
    throw new BusinessError('CPF do responsável inválido.');

  const responsavelEmail = input.responsavelEmail?.trim().toLowerCase() || null;
  if (responsavelEmail && !EMAIL_REGEX.test(responsavelEmail))
    throw new BusinessError('E-mail do responsável inválido.');

  const responsavelTelefone = input.responsavelTelefone
    ? apenasDigitos(input.responsavelTelefone)
    : null;
  if (responsavelTelefone && (responsavelTelefone.length < 10 || responsavelTelefone.length > 11))
    throw new BusinessError('Telefone do responsável inválido. Informe DDD + número.');

  const responsavelCep = input.responsavelCep ? apenasDigitos(input.responsavelCep) : null;
  if (responsavelCep && responsavelCep.length !== 8)
    throw new BusinessError('CEP do responsável inválido.');

  const responsavelUf = input.responsavelUf?.trim().toUpperCase() || null;
  if (responsavelUf && !/^[A-Z]{2}$/.test(responsavelUf))
    throw new BusinessError('UF do responsável inválida.');

  /** Data opcional em ISO; `futuroProibido` recusa data adiante de hoje. */
  const dataOpcional = (
    valorIso: string | null | undefined,
    rotulo: string,
    futuroProibido = false,
  ): Date | null => {
    if (!valorIso) return null;
    let d: Date;
    try {
      d = parseDataISO(valorIso);
    } catch {
      throw new BusinessError(`${rotulo} inválida.`);
    }
    if (futuroProibido && d.getTime() > Date.now())
      throw new BusinessError(`${rotulo} não pode ser futura.`);
    return d;
  };

  const responsavelDataNascimento = dataOpcional(
    input.responsavelDataNascimento,
    'Data de nascimento do responsável',
    true,
  );
  const responsavelDataEntrada = dataOpcional(
    input.responsavelDataEntrada,
    'Data de entrada do responsável',
  );
  const responsavelDataSaida = dataOpcional(
    input.responsavelDataSaida,
    'Data de saída do responsável',
  );
  if (
    responsavelDataEntrada &&
    responsavelDataSaida &&
    responsavelDataSaida < responsavelDataEntrada
  )
    throw new BusinessError('A saída do responsável não pode ser anterior à entrada.');

  // ---- Publicação ----
  const publicacaoLink = input.publicacaoLink?.trim() || null;
  // Só http(s): o link vira um `window.open` na tela, e esquemas como
  // `javascript:` executariam script no navegador de quem clicasse.
  if (publicacaoLink && !/^https?:\/\/\S+$/i.test(publicacaoLink))
    throw new BusinessError('O link da publicação deve começar com http:// ou https://.');

  const publicacaoData = dataOpcional(input.publicacaoData, 'Data da publicação');

  return {
    entidadeBeneficiariaId,
    tipoAjuste: input.tipoAjuste,
    descricaoResumida,
    codigoAjuste,
    numero: input.numero?.trim() || null,
    objeto,
    valorGlobal: valor,
    dataAssinatura,
    vigenciaInicial,
    vigenciaFinal,
    competenciaInicial,
    competenciaFinal,
    periodicidade: input.periodicidade,
    status,

    previsaoFederal,
    previsaoEstadual,
    previsaoMunicipal,

    fontesRecurso,
    contasBancarias,

    responsavelNome: input.responsavelNome?.trim() || null,
    responsavelCpf,
    responsavelDataNascimento,
    responsavelCep,
    responsavelLogradouro: input.responsavelLogradouro?.trim() || null,
    responsavelNumero: input.responsavelNumero?.trim() || null,
    responsavelComplemento: input.responsavelComplemento?.trim() || null,
    responsavelBairro: input.responsavelBairro?.trim() || null,
    responsavelCidade: input.responsavelCidade?.trim() || null,
    responsavelUf,
    responsavelEmail,
    responsavelTelefone,
    responsavelCargo: input.responsavelCargo?.trim() || null,
    responsavelDataEntrada,
    responsavelDataSaida,

    publicacaoLocal: input.publicacaoLocal?.trim() || null,
    publicacaoLink,
    publicacaoData,
  };
}
