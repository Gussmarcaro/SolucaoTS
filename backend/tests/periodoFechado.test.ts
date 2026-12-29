import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { TEM_BANCO, aplicarSchema, limparBanco, orgaoFake, prepararAmbiente } from './apoio';

/**
 * Período de prestação ao concedente — de ponta a ponta, com Postgres.
 *
 * A trava mora numa extension do Prisma, e é justamente o tipo de ligação que
 * nenhum teste puro alcança: a regra pode estar certa no core e a extension
 * fora da pilha, e tudo continuaria gravando. O cenário é o caso real:
 * vigência de 12/12/2026, primeiro período de 14/12 a 31/12/2026, plano fixado
 * de jan a dez/2027.
 */
describe.skipIf(!TEM_BANCO)('período de prestação fechado', () => {
  let app: Express;
  let token: string;
  let ajusteId: string;
  let notaId: string;
  let pagamentoDez: string;
  let periodoId: string;

  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const criado = async (url: string, body: unknown) => {
    const r = await auth(request(app).post(url)).send(body);
    expect(r.status, `POST ${url}: ${JSON.stringify(r.body)}`).toBe(201);
    return r.body;
  };
  const nota = (numero: string, dataEmissao: string) => ({
    ajusteId,
    numero,
    credorTipoDoc: 'CNPJ',
    credorNumeroDoc: '44555666000181',
    credorNome: 'FORNECEDOR DE TESTE LTDA',
    descricao: 'Material',
    dataEmissao,
    valorBruto: 1000,
    valorEncargos: 0,
    categoriaDespesaTipo: 3,
  });
  const pagamento = (documentoFiscalId: string, dataPagamento: string, valor: number) => ({
    ajusteId,
    documentoFiscalId,
    dataPagamento,
    valor,
    fonteRecursoTipo: 1,
    meioPagamento: 'BANCO',
    banco: 1,
    agencia: 1478,
    contaCorrente: '123655-9',
  });

  beforeAll(async () => {
    prepararAmbiente();
    aplicarSchema();
    const { prismaGlobal } = await import('@/infrastructure/database/prisma');
    await limparBanco(prismaGlobal);
    const { PrismaSuporteRepository } = await import('@/infrastructure/database/PrismaSuporteRepository');
    const { hashSenha } = await import('@/shared/auth/senha');
    const f = orgaoFake(1);
    await new PrismaSuporteRepository().provisionar({
      orgao: f.orgao,
      admin: { nome: f.admin.nome, email: f.admin.email, documento: f.admin.documento, senhaHash: await hashSenha(f.admin.senha) },
    });
    app = (await import('@/app')).app;
    const login = await request(app).post('/api/auth/login').send({ email: f.admin.email, senha: f.admin.senha });
    token = login.body.token;

    const entidade = await criado('/api/entidades', {
      razaoSocial: 'ASSOCIAÇÃO DE TESTE',
      cnpj: '44555666000181',
      cep: '01001000',
      logradouro: 'Praça da Sé',
      bairro: 'Sé',
      cidade: 'São Paulo',
      uf: 'SP',
      email: 'contato@teste.org.br',
    });
    const ajuste = await criado('/api/ajustes', {
      entidadeBeneficiariaId: entidade.id,
      tipoAjuste: 'CONVENIO',
      codigoAjuste: '2026000000000009',
      objeto: 'Atendimento',
      valorGlobal: 360000,
      dataAssinatura: '2026-12-10',
      vigenciaInicial: '2026-12-12',
      vigenciaFinal: '2027-12-11',
      competenciaInicial: '2027-01',
      competenciaFinal: '2027-12',
      periodicidade: 'ANUAL',
      fontesRecurso: [1],
      contasBancarias: [{ banco: 341, agencia: 1234, conta: '0009-0', contaTipo: 1, fonteRecursoTipo: 1 }],
    });
    ajusteId = ajuste.id;
    expect(ajuste).toMatchObject({ competenciaInicial: '2027-01', competenciaFinal: '2027-12' });

    notaId = (await criado('/api/despesas', nota('NF-1', '2026-12-20'))).id;
    pagamentoDez = (await criado('/api/pagamentos', pagamento(notaId, '2026-12-22', 600))).id;
  });

  it('o plano segue as competências fixadas: nada em 2026, doze meses em 2027', async () => {
    const itens = [{ categoria: 'Recursos Humanos', subcategoria: 'Salários', categoriaDespesaTipo: 3, valorMensal: 30000 }];
    const em2026 = await auth(request(app).put(`/api/ajustes/${ajusteId}/plano-aplicacao`)).send({ ano: 2026, itens });
    expect(em2026.status).toBe(422);
    expect(String(em2026.body.message)).toMatch(/competências do plano/);
    const em2027 = await auth(request(app).put(`/api/ajustes/${ajusteId}/plano-aplicacao`)).send({ ano: 2027, itens });
    expect(em2027.status, JSON.stringify(em2027.body)).toBe(200);
    const meses = (em2027.body as { ano: number; mes: number }[]).filter((i) => i.ano === 2027).map((i) => i.mes);
    expect(meses).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('cria o período, recusa sobreposição e sugere o mês seguinte', async () => {
    periodoId = (await criado('/api/periodos-prestacao', { ajusteId, inicio: '2026-12-14', fim: '2026-12-31' })).id;
    const choque = await auth(request(app).post('/api/periodos-prestacao')).send({ ajusteId, inicio: '2026-12-31', fim: '2027-01-31' });
    expect(choque.status).toBe(422);
    const lista = await auth(request(app).get(`/api/periodos-prestacao?ajusteId=${ajusteId}`));
    expect(lista.body.sugestao).toEqual({ inicio: '2027-01-01', fim: '2027-01-31' });
  });

  it('as despesas e o RP do período saem do recorte', async () => {
    const d = await auth(request(app).get(`/api/periodos-prestacao/${periodoId}/despesas`));
    expect(d.status, JSON.stringify(d.body)).toBe(200);
    expect(d.body.relatorio.totais).toMatchObject({ contabilizado: 1000, pagoNoPeriodo: 600, aPagar: 400 });

    const rp = await auth(request(app).get(`/api/periodos-prestacao/${periodoId}/demonstrativo`));
    expect(rp.status, JSON.stringify(rp.body)).toBe(200);
    expect(rp.body.periodo).toEqual({ de: '2026-12-14', ate: '2026-12-31' });
    expect(rp.body.textos.signatario).toMatch(/no período de 14\/12\/2026 a 31\/12\/2026/);
  });

  it('fechado, trava o que tem data dentro dele — e só isso', async () => {
    const fechar = await auth(request(app).post(`/api/periodos-prestacao/${periodoId}/fechar`));
    expect(fechar.status, JSON.stringify(fechar.body)).toBe(200);
    const f = await auth(request(app).get(`/api/periodos-prestacao?ajusteId=${ajusteId}`));
    expect(f.body.periodos[0].situacao).toBe('FECHADO');

    const nova = await auth(request(app).post('/api/despesas')).send(nota('NF-2', '2026-12-28'));
    expect(nova.status, JSON.stringify(nova.body)).toBe(409);
    expect(nova.body.code).toBe('PERIODO_FECHADO');

    const excluir = await auth(request(app).delete(`/api/pagamentos/${pagamentoDez}`));
    expect(excluir.status).toBe(409);

    const editar = await auth(request(app).put(`/api/despesas/${notaId}`)).send({ ...nota('NF-1', '2026-12-20'), valorBruto: 900 });
    expect(editar.status).toBe(409);

    // A nota de dezembro paga em janeiro: o pagamento é de janeiro, e passa.
    await criado('/api/pagamentos', pagamento(notaId, '2027-01-10', 400));
    // Lançamento de janeiro, fora do período fechado, também.
    await criado('/api/despesas', nota('NF-3', '2027-01-05'));

    const editarPeriodo = await auth(request(app).put(`/api/periodos-prestacao/${periodoId}`)).send({ inicio: '2026-12-12', fim: '2026-12-31' });
    expect(editarPeriodo.status).toBe(422);
  });

  it('reaberto, volta a aceitar', async () => {
    const r = await auth(request(app).post(`/api/periodos-prestacao/${periodoId}/reabrir`));
    expect(r.status).toBe(200);
    expect(r.body.situacao).toBe('ABERTO');
    const excluir = await auth(request(app).delete(`/api/pagamentos/${pagamentoDez}`));
    expect(excluir.status, JSON.stringify(excluir.body)).toBe(204);
  });
});
