import { Prisma, type PrismaClient } from '@prisma/client';
import { AppError } from '@/shared/errors';
import { tenantAtual } from '@/shared/contexto';
import { br } from '@/core/periodoPrestacao/periodo';
import {
  CAMPO_DATA,
  MODELOS_TRAVADOS,
  MOTIVO_PERIODO_FECHADO,
  camposDeConteudo,
  dataIso,
  type ModeloTravado,
} from '@/core/periodoPrestacao/trava';

/**
 * A trava do período de prestação fechado, aplicada a **toda** gravação.
 *
 * Extension, e não checagem nos casos de uso, pelo mesmo motivo da auditoria e
 * do tenant: despesa, pagamento, receita e transferência são gravados por
 * muitos caminhos — o formulário, o rateio, a despesa com pagamento junto, o
 * atalho da conciliação. Checar em cada um é confiar em que ninguém esqueça no
 * próximo. A regra (o que é conteúdo, qual data conta) fica no core, pura.
 *
 * Lê o estado anterior com o client **sem** extensions, recortado pelo órgão
 * do contexto quando há um.
 */

let base: PrismaClient | null = null;

export function definirClientePeriodo(c: PrismaClient): void {
  base = c;
}

const ESCRITAS = new Set(['create', 'createMany', 'update', 'updateMany', 'upsert', 'delete', 'deleteMany']);

type Linha = Record<string, unknown>;

const ehObjetoSimples = (v: unknown) =>
  v != null && typeof v === 'object' && !(v instanceof Date) && (v as object).constructor === Object && !('set' in (v as object));

function delegado(modelo: ModeloTravado) {
  const nome = (modelo.charAt(0).toLowerCase() + modelo.slice(1)) as 'documentoFiscal';
  return (base as unknown as Record<string, PrismaClient["documentoFiscal"]>)[nome];
}

/** O ajuste de um lançamento — ou os do rateio, na nota rateada. */
async function ajustesDe(modelo: ModeloTravado, linha: Linha): Promise<string[]> {
  const ajuste =
    (linha.ajusteId as string | null | undefined) ??
    ((linha.ajuste as { connect?: { id?: string } } | undefined)?.connect?.id ?? null);
  if (ajuste) return [ajuste];
  if (modelo === 'DocumentoFiscal') {
    const rateioId =
      (linha.rateioId as string | null | undefined) ??
      ((linha.rateio as { connect?: { id?: string } } | undefined)?.connect?.id ?? null);
    if (rateioId) {
      const ps = await base!.rateioParticipante.findMany({ where: { rateioId }, select: { ajusteId: true } });
      return ps.map((p) => p.ajusteId).filter((x): x is string => !!x);
    }
  }
  return [];
}

async function conferir(modelo: ModeloTravado, linha: Linha): Promise<void> {
  const data = dataIso(linha[CAMPO_DATA[modelo]]);
  if (!data) return;
  const ajustes = await ajustesDe(modelo, linha);
  if (!ajustes.length) return;
  const fechado = await base!.periodoPrestacao.findFirst({
    where: { ajusteId: { in: ajustes }, situacao: 'FECHADO', inicio: { lte: new Date(data) }, fim: { gte: new Date(data) } },
    select: { inicio: true, fim: true },
  });
  if (fechado)
    throw new AppError(
      MOTIVO_PERIODO_FECHADO(br(fechado.inicio.toISOString().slice(0, 10)), br(fechado.fim.toISOString().slice(0, 10))),
      409,
      'PERIODO_FECHADO',
    );
}

/** O que precisa ser lido do registro anterior para decidir. */
function selecaoAnterior(modelo: ModeloTravado, dados: Linha | null) {
  const sel: Record<string, true> = { ajusteId: true, [CAMPO_DATA[modelo]]: true };
  if (modelo === 'DocumentoFiscal') sel.rateioId = true;
  for (const [k, v] of Object.entries(dados ?? {})) if (!ehObjetoSimples(v)) sel[k] = true;
  return sel;
}

const comTenant = (where: unknown) => {
  const t = tenantAtual();
  return t ? { AND: [where ?? {}, { clienteId: t }] } : (where ?? {});
};

async function anteriores(modelo: ModeloTravado, where: unknown, dados: Linha | null, varios: boolean): Promise<Linha[]> {
  const d = delegado(modelo);
  const select = selecaoAnterior(modelo, dados);
  if (varios) return (await d.findMany({ where: comTenant(where) as never, select: select as never })) as Linha[];
  const um = await d.findFirst({ where: comTenant(where) as never, select: select as never });
  return um ? [um as Linha] : [];
}

/** Uma gravação sobre um registro existente: o antes e o depois. */
async function conferirAlteracao(modelo: ModeloTravado, antes: Linha, dados: Linha, comparar: boolean) {
  if (!camposDeConteudo(modelo, dados, comparar ? antes : null).length) return;
  await conferir(modelo, antes);
  const depois: Linha = { ...antes };
  for (const [k, v] of Object.entries(dados)) if (v !== undefined) depois[k] = v;
  await conferir(modelo, depois);
}

export const extensaoPeriodoFechado = Prisma.defineExtension({
  name: 'periodoFechado',
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        if (!base || !MODELOS_TRAVADOS.includes(model as ModeloTravado) || !ESCRITAS.has(operation))
          return query(args);
        const modelo = model as ModeloTravado;
        const a = args as { where?: unknown; data?: unknown; create?: Linha; update?: Linha };

        switch (operation) {
          case 'create':
            await conferir(modelo, a.data as Linha);
            break;
          case 'createMany': {
            const lista = Array.isArray(a.data) ? (a.data as Linha[]) : [a.data as Linha];
            for (const l of lista) await conferir(modelo, l);
            break;
          }
          case 'update': {
            const dados = a.data as Linha;
            for (const antes of await anteriores(modelo, a.where, dados, false))
              await conferirAlteracao(modelo, antes, dados, true);
            break;
          }
          case 'upsert': {
            const [antes] = await anteriores(modelo, a.where, a.update ?? null, false);
            if (antes) await conferirAlteracao(modelo, antes, a.update ?? {}, true);
            else await conferir(modelo, a.create ?? {});
            break;
          }
          case 'updateMany': {
            const dados = a.data as Linha;
            // Sem conteúdo (conciliar, apropriar) não há o que ler.
            if (!camposDeConteudo(modelo, dados).length) break;
            for (const antes of await anteriores(modelo, a.where, dados, true))
              await conferirAlteracao(modelo, antes, dados, false);
            break;
          }
          case 'delete':
          case 'deleteMany':
            for (const antes of await anteriores(modelo, a.where, null, operation === 'deleteMany'))
              await conferir(modelo, antes);
            break;
        }
        return query(args);
      },
    },
  },
});
