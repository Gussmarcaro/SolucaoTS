import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { TEM_BANCO, aplicarSchema, limparBanco, orgaoFake, prepararAmbiente } from './apoio';

/**
 * O contrato assinado, anexado ao cadastro de Contratos.
 *
 * `Anexo` é filho e a extension de tenant só recorta as raízes: quem mantém o
 * isolamento é a conferência do dono (`ContratoFirmado`, que é raiz) antes de
 * tocar no arquivo. O teste prova os dois lados — o caminho de quem é dono, e o
 * órgão vizinho não alcançando nada pelo id.
 */
describe.skipIf(!TEM_BANCO)('anexos do contrato', () => {
  let app: Express;
  let tokenA: string;
  let tokenB: string;
  let contratoId: string;
  let anexoId: string;

  const PDF = Buffer.from('%PDF-1.4\n% contrato de teste\n%%EOF\n');

  beforeAll(async () => {
    prepararAmbiente();
    aplicarSchema();

    const { prismaGlobal } = await import('@/infrastructure/database/prisma');
    await limparBanco(prismaGlobal);

    const { PrismaSuporteRepository } = await import('@/infrastructure/database/PrismaSuporteRepository');
    const { hashSenha } = await import('@/shared/auth/senha');
    const repo = new PrismaSuporteRepository();
    for (const n of [1, 2]) {
      const f = orgaoFake(n);
      await repo.provisionar({
        orgao: f.orgao,
        admin: { nome: f.admin.nome, email: f.admin.email, documento: f.admin.documento, senhaHash: await hashSenha(f.admin.senha) },
      });
    }

    app = (await import('@/app')).app;
    const entrar = async (n: number) => {
      const f = orgaoFake(n);
      const r = await request(app).post('/api/auth/login').send({ email: f.admin.email, senha: f.admin.senha });
      expect(r.status).toBe(200);
      return r.body.token as string;
    };
    tokenA = await entrar(1);
    tokenB = await entrar(2);

    const r = await request(app)
      .post('/api/contratos')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        numero: '001/2026',
        credorNome: 'PRESTADORA EXEMPLO LTDA',
        credorDocumento: '44555666000181',
        credorDocumentoTipo: 'CNPJ',
        naturezaContratacao: 'Serviços',
        objeto: 'Prestação de serviços',
        dataAssinatura: '2026-01-10',
        vigenciaInicio: '2026-01-10',
        vigenciaFim: '2026-12-31',
        valorMontante: 1000,
      });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    contratoId = r.body.id;
  });

  it('anexa o contrato assinado, lista e devolve o mesmo arquivo', async () => {
    const env = await request(app)
      .post(`/api/contratos/${contratoId}/anexos`)
      .set('Authorization', `Bearer ${tokenA}`)
      .field('tipo', 'CONTRATO')
      .attach('arquivo', PDF, { filename: 'contrato.pdf', contentType: 'application/pdf' });
    expect(env.status, JSON.stringify(env.body)).toBe(201);
    anexoId = env.body.id;

    const lista = await request(app).get(`/api/contratos/${contratoId}/anexos`).set('Authorization', `Bearer ${tokenA}`);
    expect(lista.status).toBe(200);
    expect(lista.body).toHaveLength(1);
    expect(lista.body[0]).toMatchObject({ tipo: 'CONTRATO', nome: 'contrato.pdf', tamanho: PDF.length });

    const baixa = await request(app)
      .get(`/api/contratos/${contratoId}/anexos/${anexoId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .buffer(true)
      .parse((res, cb) => {
        const partes: Buffer[] = [];
        res.on('data', (c: Buffer) => partes.push(c));
        res.on('end', () => cb(null, Buffer.concat(partes)));
      });
    expect(baixa.status).toBe(200);
    expect(Buffer.compare(baixa.body as Buffer, PDF)).toBe(0);
  });

  it('papel que não é de contrato é recusado', async () => {
    // "Comprovante de pagamento" num contrato é engano, e nenhuma tela o
    // mostraria ali.
    const r = await request(app)
      .post(`/api/contratos/${contratoId}/anexos`)
      .set('Authorization', `Bearer ${tokenA}`)
      .field('tipo', 'COMPROVANTE_PAGAMENTO')
      .attach('arquivo', PDF, { filename: 'x.pdf', contentType: 'application/pdf' });
    expect(r.status).toBe(422);
  });

  it('o órgão vizinho não alcança o contrato nem o arquivo pelo id', async () => {
    const auth = (r: request.Test) => r.set('Authorization', `Bearer ${tokenB}`);
    expect((await auth(request(app).get(`/api/contratos/${contratoId}/anexos`))).status).toBe(404);
    expect((await auth(request(app).get(`/api/contratos/${contratoId}/anexos/${anexoId}`))).status).toBe(404);
    expect((await auth(request(app).delete(`/api/contratos/${contratoId}/anexos/${anexoId}`))).status).toBe(404);
    const env = await auth(request(app).post(`/api/contratos/${contratoId}/anexos`))
      .field('tipo', 'CONTRATO')
      .attach('arquivo', PDF, { filename: 'intruso.pdf', contentType: 'application/pdf' });
    expect(env.status).toBe(404);
  });

  it('o dono remove o arquivo', async () => {
    const r = await request(app)
      .delete(`/api/contratos/${contratoId}/anexos/${anexoId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(r.status).toBe(204);
    const lista = await request(app).get(`/api/contratos/${contratoId}/anexos`).set('Authorization', `Bearer ${tokenA}`);
    expect(lista.body).toHaveLength(0);
  });
});
