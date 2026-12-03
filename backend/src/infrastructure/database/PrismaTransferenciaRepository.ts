import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { tenantObrigatorio } from '@/shared/contexto';
import { paraDataISO } from '@/shared/datas';
import { contasCadastroDoAjuste } from '@/core/transferencia/transferencia';
import type {
  ContaResumo,
  GravarTransferencia,
  ITransferenciaRepository,
  Transferencia,
} from '@/application/transferencia/ITransferenciaRepository';

const conta = {
  select: { id: true, banco: true, agencia: true, conta: true, contaTipo: true, fonteRecursoTipo: true, apelido: true },
} as const;

const selecao = {
  id: true,
  ajusteId: true,
  data: true,
  valor: true,
  descricao: true,
  origemConta: conta,
  destinoConta: conta,
  grupoOrigem: { select: { id: true, numero: true } },
  grupoDestino: { select: { id: true, numero: true } },
} satisfies Prisma.TransferenciaContaSelect;

type Row = Prisma.TransferenciaContaGetPayload<{ select: typeof selecao }>;

export function transferenciaDeRow(r: Row): Transferencia {
  return {
    id: r.id,
    ajusteId: r.ajusteId,
    data: paraDataISO(r.data),
    valor: Number(r.valor),
    origem: r.origemConta,
    destino: r.destinoConta,
    descricao: r.descricao,
    grupoOrigem: r.grupoOrigem,
    grupoDestino: r.grupoDestino,
  };
}

export const selecaoTransferencia = selecao;

/**
 * As contas do cadastro que o ajuste declara.
 *
 * **Parte do `Ajuste`**, que é raiz de tenant e sai recortado pela extension:
 * consultar `AjusteContaBancaria` direto, pelo id que veio da requisição,
 * trariam as contas de um ajuste de outro órgão. Exportada porque a
 * conciliação precisa da mesma resposta para o atalho "Lançar como
 * transferência" — duas consultas para a mesma pergunta divergiriam.
 */
export async function contasCadastroDoAjusteNoBanco(ajusteId: string): Promise<ContaResumo[]> {
  const ajuste = await prisma.ajuste.findFirst({
    where: { id: ajusteId },
    select: { contasBancarias: { select: { contaBancariaId: true, banco: true, agencia: true, conta: true, contaTipo: true } } },
  });
  if (!ajuste || !ajuste.contasBancarias.length) return [];
  const cadastro = await prisma.contaBancaria.findMany({
    select: conta.select,
    orderBy: [{ banco: 'asc' }, { conta: 'asc' }, { contaTipo: 'asc' }],
  });
  return contasCadastroDoAjuste(cadastro, ajuste.contasBancarias);
}

export class PrismaTransferenciaRepository implements ITransferenciaRepository {
  async listar(ajusteId: string, periodo?: { de?: Date; ate?: Date }): Promise<Transferencia[]> {
    const data: Prisma.DateTimeFilter = {};
    if (periodo?.de) data.gte = periodo.de;
    if (periodo?.ate) data.lte = periodo.ate;
    const rows = await prisma.transferenciaConta.findMany({
      where: { ajusteId, ...(Object.keys(data).length ? { data } : {}) },
      select: selecao,
      orderBy: [{ data: 'desc' }, { criadoEm: 'desc' }],
    });
    return rows.map(transferenciaDeRow);
  }

  async buscarPorId(id: string): Promise<Transferencia | null> {
    const r = await prisma.transferenciaConta.findFirst({ where: { id }, select: selecao });
    return r ? transferenciaDeRow(r) : null;
  }

  contasDoAjuste(ajusteId: string): Promise<ContaResumo[]> {
    return contasCadastroDoAjusteNoBanco(ajusteId);
  }

  async criar(d: GravarTransferencia): Promise<Transferencia> {
    const r = await prisma.transferenciaConta.create({
      data: { clienteId: tenantObrigatorio('TransferenciaConta'), ...d },
      select: selecao,
    });
    return transferenciaDeRow(r);
  }

  async atualizar(id: string, d: GravarTransferencia): Promise<Transferencia> {
    const r = await prisma.transferenciaConta.update({ where: { id }, data: d, select: selecao });
    return transferenciaDeRow(r);
  }

  async excluir(id: string): Promise<void> {
    await prisma.transferenciaConta.delete({ where: { id } });
  }
}
