import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { paraDataISO, parseDataISO } from '@/shared/datas';
import { tenantObrigatorio } from '@/shared/contexto';
import type { PeriodoPrestacao } from '@/core/periodoPrestacao/periodo';
import type { DadosPeriodo, IPeriodoPrestacaoRepository } from '@/application/periodoPrestacao/PeriodoPrestacaoUseCases';

const selecao = {
  id: true,
  ajusteId: true,
  inicio: true,
  fim: true,
  situacao: true,
  observacao: true,
  fechadoEm: true,
  fechadoPor: true,
} satisfies Prisma.PeriodoPrestacaoSelect;

type Row = Prisma.PeriodoPrestacaoGetPayload<{ select: typeof selecao }>;

const toDomain = (r: Row): PeriodoPrestacao => ({
  id: r.id,
  ajusteId: r.ajusteId,
  inicio: paraDataISO(r.inicio),
  fim: paraDataISO(r.fim),
  situacao: r.situacao,
  observacao: r.observacao,
  fechadoEm: r.fechadoEm ? r.fechadoEm.toISOString() : null,
  fechadoPor: r.fechadoPor,
});

/**
 * `PeriodoPrestacao` é raiz de tenant (tem `clienteId`), e o ajuste também:
 * as duas consultas saem recortadas pela extension.
 */
export class PrismaPeriodoPrestacaoRepository implements IPeriodoPrestacaoRepository {
  async ajuste(ajusteId: string) {
    const a = await prisma.ajuste.findFirst({ where: { id: ajusteId }, select: { vigenciaInicial: true } });
    return a ? { vigenciaInicial: a.vigenciaInicial ? paraDataISO(a.vigenciaInicial) : null } : null;
  }

  async listar(ajusteId: string) {
    const rows = await prisma.periodoPrestacao.findMany({ where: { ajusteId }, select: selecao, orderBy: { inicio: 'asc' } });
    return rows.map(toDomain);
  }

  async buscar(id: string) {
    const r = await prisma.periodoPrestacao.findFirst({ where: { id }, select: selecao });
    return r ? toDomain(r) : null;
  }

  async criar(ajusteId: string, d: DadosPeriodo) {
    const r = await prisma.periodoPrestacao.create({
      data: {
        clienteId: tenantObrigatorio('PeriodoPrestacao'),
        ajusteId,
        inicio: parseDataISO(d.inicio),
        fim: parseDataISO(d.fim),
        observacao: d.observacao,
      },
      select: selecao,
    });
    return toDomain(r);
  }

  async atualizar(id: string, d: DadosPeriodo) {
    const r = await prisma.periodoPrestacao.update({
      where: { id },
      data: { inicio: parseDataISO(d.inicio), fim: parseDataISO(d.fim), observacao: d.observacao },
      select: selecao,
    });
    return toDomain(r);
  }

  async situacao(id: string, fechado: boolean, usuarioId: string | null) {
    const r = await prisma.periodoPrestacao.update({
      where: { id },
      data: fechado
        ? { situacao: 'FECHADO', fechadoEm: new Date(), fechadoPor: usuarioId }
        : { situacao: 'ABERTO', fechadoEm: null, fechadoPor: null },
      select: selecao,
    });
    return toDomain(r);
  }

  async excluir(id: string) {
    await prisma.periodoPrestacao.delete({ where: { id } });
  }
}
