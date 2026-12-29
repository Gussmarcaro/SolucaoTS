/**
 * O que um período de prestação **fechado** trava.
 *
 * O RP e a relação de despesas entregues à prefeitura são fotografia do
 * período. Se a nota de dezembro pudesse mudar de valor depois de prestada, o
 * documento assinado deixaria de bater com o sistema sem ninguém perceber.
 * Fechado o período, os lançamentos com data dentro dele não se criam, não se
 * alteram e não se excluem — até alguém reabri-lo, o que fica registrado.
 *
 * ## O que continua livre, e por quê
 *
 * Travar a linha inteira quebraria o resto do ano:
 *
 * - **a apropriação na prestação anual** (`prestacaoId`): a prestação do Audesp
 *   soma o exercício inteiro, inclusive os meses já prestados à prefeitura;
 * - **a conciliação** (`conciliacaoGrupoId`, `grupoOrigemId`, `grupoDestinoId`):
 *   o extrato de dezembro costuma chegar depois do fechamento de dezembro, e
 *   conciliar não muda valor nem data — confirma o que foi lançado;
 * - **o arquivo da nota** e o **nome do credor** propagado do cadastro: não são
 *   números do período.
 *
 * Qualquer outro campo é conteúdo, e conteúdo está travado. A lista é de
 * **liberados**, e não de travados, de propósito: campo novo nasce travado, e
 * esquecer de acrescentá-lo aqui erra para o lado seguro.
 *
 * Puro, conferido sem banco (`tests/periodoPrestacao.test.ts`). Quem aplica é a
 * extension do Prisma (`extensaoPeriodoFechado.ts`), para valer em todo caminho
 * que grave — tela, rateio, conciliação — e não só nos que lembrarem de checar.
 */

export type ModeloTravado = 'DocumentoFiscal' | 'Pagamento' | 'Receita' | 'TransferenciaConta';

export const MODELOS_TRAVADOS: readonly ModeloTravado[] = [
  'DocumentoFiscal',
  'Pagamento',
  'Receita',
  'TransferenciaConta',
];

const SEMPRE_LIVRES = ['atualizadoEm', 'criadoPor', 'clienteId', 'prestacaoId', 'prestacao', 'buscaTexto'];

export const CAMPOS_LIVRES: Record<ModeloTravado, ReadonlySet<string>> = {
  DocumentoFiscal: new Set([
    ...SEMPRE_LIVRES,
    'credorNome',
    'arquivo',
    'arquivoChave',
    'arquivoNome',
    'arquivoTamanho',
    'arquivoEnviadoEm',
  ]),
  Pagamento: new Set([...SEMPRE_LIVRES, 'conciliacaoGrupoId', 'conciliacaoGrupo']),
  Receita: new Set([...SEMPRE_LIVRES, 'conciliacaoGrupoId', 'conciliacaoGrupo']),
  TransferenciaConta: new Set([
    ...SEMPRE_LIVRES,
    'grupoOrigemId',
    'grupoOrigem',
    'grupoDestinoId',
    'grupoDestino',
  ]),
};

/** A data que decide a que período o lançamento pertence. */
export const CAMPO_DATA: Record<ModeloTravado, string> = {
  // "Contabilizada" é pela emissão — é o que o RP usa.
  DocumentoFiscal: 'dataEmissao',
  Pagamento: 'dataPagamento',
  // A receita entra no período em que o dinheiro chegou.
  Receita: 'dataRepasse',
  TransferenciaConta: 'data',
};

const igual = (a: unknown, b: unknown): boolean => {
  if (a instanceof Date || b instanceof Date) {
    const ta = a instanceof Date ? a.getTime() : a == null ? null : new Date(a as string).getTime();
    const tb = b instanceof Date ? b.getTime() : b == null ? null : new Date(b as string).getTime();
    return ta === tb;
  }
  if (a != null && b != null && typeof a === 'object' && 'toString' in a) return String(a) === String(b);
  return a === b || (a == null && b == null) || String(a) === String(b);
};

/**
 * Os campos de conteúdo que a gravação muda.
 *
 * Com o registro anterior à mão (`update` por id), só conta o que **muda de
 * valor**: apropriar um pagamento regrava o mesmo `ajusteId`, e isso não é
 * alteração. Sem ele (`updateMany`), todo campo enviado fora da lista conta.
 */
export function camposDeConteudo(
  modelo: ModeloTravado,
  dados: Record<string, unknown>,
  anterior?: Record<string, unknown> | null,
): string[] {
  const livres = CAMPOS_LIVRES[modelo];
  return Object.keys(dados).filter((k) => {
    if (livres.has(k) || dados[k] === undefined) return false;
    if (anterior && k in anterior) {
      const v = dados[k];
      // `{ set: x }` é a forma longa da atribuição.
      const novo = v != null && typeof v === 'object' && 'set' in (v as object) ? (v as { set: unknown }).set : v;
      if (typeof novo !== 'object' || novo === null || novo instanceof Date) return !igual(novo, anterior[k]);
    }
    return true;
  });
}

/** Lê a data ISO de um valor que pode vir como `Date` ou texto. */
export function dataIso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  if (typeof v === 'object' && 'set' in (v as object)) return dataIso((v as { set: unknown }).set);
  return null;
}

export const MOTIVO_PERIODO_FECHADO = (inicio: string, fim: string) =>
  `O período de prestação de ${inicio} a ${fim} está fechado: os lançamentos com data dentro dele não podem ` +
  'ser incluídos, alterados nem excluídos. Para corrigir, reabra o período em Prestação de Contas → Períodos.';
