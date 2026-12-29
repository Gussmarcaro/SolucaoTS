import type { Request, Response, NextFunction } from 'express';
import { PeriodoPrestacaoUseCases } from '@/application/periodoPrestacao/PeriodoPrestacaoUseCases';
import { PrismaPeriodoPrestacaoRepository } from '@/infrastructure/database/PrismaPeriodoPrestacaoRepository';
import { DemonstrativoUseCase } from '@/application/documento/DemonstrativoUseCase';
import { PrismaDemonstrativoRepository } from '@/infrastructure/database/PrismaDemonstrativoRepository';
import { RelatorioUseCases, hojeEmSaoPaulo } from '@/application/relatorio/RelatorioUseCases';
import { PrismaRelatorioRepository } from '@/infrastructure/database/PrismaRelatorioRepository';
import { NotFoundError } from '@/shared/errors';

const repo = new PrismaPeriodoPrestacaoRepository();
const casos = new PeriodoPrestacaoUseCases(repo);
const demonstrativo = new DemonstrativoUseCase(new PrismaDemonstrativoRepository());
const relatorios = new RelatorioUseCases(new PrismaRelatorioRepository());

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Períodos da prestação de contas ao concedente — Prestação de Contas →
 * Períodos. O ajuste vem da query; o órgão sai do token, pela extension.
 *
 * O RP e as despesas do período ficam **aqui**, e não só em Relatórios: quem
 * presta contas tem `PRESTACAO_CONTAS`, e exigir também `RELATORIOS` para
 * imprimir o próprio RP trancaria o caminho principal desta tela.
 */
export class PeriodoPrestacaoController {
  private async rodar(res: Response, next: NextFunction, fn: () => Promise<unknown>, status = 200) {
    try {
      const r = await fn();
      return r === undefined ? res.status(204).end() : res.status(status).json(r);
    } catch (e) {
      return next(e);
    }
  }

  listar(req: Request, res: Response, next: NextFunction) {
    const hoje = typeof req.query.hoje === 'string' && ISO.test(req.query.hoje) ? req.query.hoje : hojeEmSaoPaulo();
    return this.rodar(res, next, () => casos.listar((req.query.ajusteId as string | undefined) || undefined, hoje));
  }

  criar(req: Request, res: Response, next: NextFunction) {
    return this.rodar(res, next, () => casos.criar((req.body?.ajusteId as string | undefined) || undefined, req.body ?? {}), 201);
  }

  atualizar(req: Request, res: Response, next: NextFunction) {
    return this.rodar(res, next, () => casos.atualizar(req.params.id, req.body ?? {}));
  }

  fechar(req: Request, res: Response, next: NextFunction) {
    return this.rodar(res, next, () => casos.fechar(req.params.id));
  }

  reabrir(req: Request, res: Response, next: NextFunction) {
    return this.rodar(res, next, () => casos.reabrir(req.params.id));
  }

  excluir(req: Request, res: Response, next: NextFunction) {
    return this.rodar(res, next, async () => {
      await casos.excluir(req.params.id);
      return undefined;
    });
  }

  /** ANEXO RP-06/08/10/12/14 do período. `?saldoAnterior=` como no anual. */
  demonstrativo(req: Request, res: Response, next: NextFunction) {
    const saldo = (req.query.saldoAnterior as string | undefined) || undefined;
    return this.rodar(res, next, () => demonstrativo.doPeriodo(req.params.id, saldo));
  }

  /** Despesas contabilizadas, pagas e a pagar do período — o mesmo cálculo de Relatórios. */
  despesas(req: Request, res: Response, next: NextFunction) {
    return this.rodar(res, next, async () => {
      const p = await repo.buscar(req.params.id);
      if (!p) throw new NotFoundError('Período não encontrado.');
      return { periodo: p, relatorio: await relatorios.despesas({ de: p.inicio, ate: p.fim, ajusteId: p.ajusteId }) };
    });
  }
}
