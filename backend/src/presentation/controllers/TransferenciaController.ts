import type { Request, Response, NextFunction } from 'express';
import { TransferenciaUseCases } from '@/application/transferencia/TransferenciaUseCases';
import { PrismaTransferenciaRepository } from '@/infrastructure/database/PrismaTransferenciaRepository';

const casos = new TransferenciaUseCases(new PrismaTransferenciaRepository());

/**
 * Transferências entre contas — Execução → Financeiro, dentro do portão da
 * parceria. O ajuste vem da query (como nas outras telas da Execução) e o
 * órgão nunca vem da requisição: sai do token, pela extension de tenant.
 */
export class TransferenciaController {
  async listar(req: Request, res: Response, next: NextFunction) {
    try {
      return res.json(await casos.listar((req.query.ajusteId as string | undefined) || undefined));
    } catch (e) {
      return next(e);
    }
  }

  async contas(req: Request, res: Response, next: NextFunction) {
    try {
      return res.json(await casos.contas((req.query.ajusteId as string | undefined) || undefined));
    } catch (e) {
      return next(e);
    }
  }

  async criar(req: Request, res: Response, next: NextFunction) {
    try {
      return res.status(201).json(await casos.criar(req.body ?? {}));
    } catch (e) {
      return next(e);
    }
  }

  async atualizar(req: Request, res: Response, next: NextFunction) {
    try {
      return res.json(await casos.atualizar(req.params.id, req.body ?? {}));
    } catch (e) {
      return next(e);
    }
  }

  async excluir(req: Request, res: Response, next: NextFunction) {
    try {
      await casos.excluir(req.params.id);
      return res.status(204).end();
    } catch (e) {
      return next(e);
    }
  }
}
