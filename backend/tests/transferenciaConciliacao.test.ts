import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { TEM_BANCO, aplicarSchema, limparBanco, orgaoFake, prepararAmbiente } from './apoio';

/**
 * A aplicação automática (BB Rende Fácil) de ponta a ponta.
 *
 * O extrato da corrente traz um débito (o banco aplicou) e um crédito (o banco
 * resgatou). Nenhum dos dois é pagamento ou receita. O atalho da conciliação
 * transforma cada linha numa transferência entre a corrente e a aplicação — e
 * já a concilia. O teste confere os elos que nenhum teste puro alcança:
 *
 * - corrente e aplicação têm **o mesmo número**, e só o tipo as separa — no
 *   cadastro, no ajuste, na coluna do sistema e no saldo da Disponibilidade;
 * - a transferência conciliada não se exclui; desfeito o par, exclui;
 * - o saldo sugerido tira da corrente o que foi para a aplicação.
 *
 * Números fictícios.
 */
describe.skipIf(!TEM_BANCO)('transferência entre contas pela conciliação', () => {
  let app: Express;
  let token: string;
  let ajusteId: string;
  let corrente: string;
  let aplicacao: string;
  let debito: string;
  let credito: string;

  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = async (url: string) => {
    const r = await auth(request(app).get(url));
    expect(r.status, `GET ${url}: ${JSON.stringify(r.body)}`).toBe(200);
    return r.body;
  };
  const criado = async (url: string, body: unknown) => {
    const r = await auth(request(app).post(url)).send(body);
    expect(r.status, `POST ${url}: ${JSON.stringify(r.body)}`).toBe(201);
    return r.body;
  };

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
    expect(login.status).toBe(200);
    token = login.body.token;

    corrente = (await criado('/api/contas-bancarias', { banco: 1, agencia: '1234', conta: '99999-1', contaTipo: 1, fonteRecursoTipo: 1 })).id;
    aplicacao = (await criado('/api/contas-bancarias', { banco: 1, agencia: '1234', conta: '99999-1', contaTipo: 2, fonteRecursoTipo: 1 })).id;

    const entidade = await criado('/api/entidades', {
      razaoSocial: 'ASSOCIAÇÃO EXEMPLO',
      cnpj: '44555666000181',
      cep: '01001000',
      logradouro: 'Praça da Sé',
      bairro: 'Sé',
      cidade: 'São Paulo',
      uf: 'SP',
      email: 'contato@exemplo.org.br',
    });
    ajusteId = (
      await criado('/api/ajustes', {
        entidadeBeneficiariaId: entidade.id,
        tipoAjuste: 'CONVENIO',
        codigoAjuste: '2026000000000009',
        objeto: 'Atendimento',
        valorGlobal: 100000,
        dataAssinatura: '2026-01-10',
        vigenciaInicial: '2026-01-15',
        vigenciaFinal: '2026-12-31',
        periodicidade: 'ANUAL',
        fontesRecurso: [1],
        contasBancarias: [
          { contaBancariaId: corrente, banco: 1, agencia: 1234, conta: '99999-1', contaTipo: 1, fonteRecursoTipo: 1 },
          { contaBancariaId: aplicacao, banco: 1, agencia: 1234, conta: '99999-1', contaTipo: 2, fonteRecursoTipo: 1 },
        ],
      })
    ).id;

    // O OFX do Banco do Brasil vem sem agência — é assim que as linhas entram.
    const cliente = await prismaGlobal.cliente.findFirstOrThrow({ select: { id: true } });
    const linha = (fitId: string, data: string, valor: number) => ({
      clienteId: cliente.id,
      banco: 1,
      agencia: null,
      conta: '99999-1',
      fitId,
      data: new Date(`${data}T00:00:00Z`),
      valor,
      tipo: valor < 0 ? ('DEBITO' as const) : ('CREDITO' as const),
      descricao: 'BB RENDE FACIL',
    });
    await prismaGlobal.lancamentoExtrato.createMany({
      data: [linha('F1', '2026-03-02', -5000), linha('F2', '2026-03-10', 1200)],
    });
    const linhas = await get(`/api/conciliacao?ajusteId=${ajusteId}`);
    debito = linhas.find((l: { valor: number }) => l.valor < 0).id;
    credito = linhas.find((l: { valor: number }) => l.valor > 0).id;
    expect(linhas.every((l: { pareceTransferencia: boolean }) => l.pareceTransferencia)).toBe(true);
  });

  it('a parceria oferece as duas contas, separadas pelo tipo', async () => {
    const contas = await get(`/api/transferencias/contas?ajusteId=${ajusteId}`);
    expect(contas.map((c: { id: string }) => c.id).sort()).toEqual([corrente, aplicacao].sort());
  });

  it('o atalho cria as transferências e já as concilia', async () => {
    const r = await criado(`/api/conciliacao/transferencias?ajusteId=${ajusteId}&contaBancariaId=${corrente}`, {
      extratoIds: [debito, credito],
      contrapartidaContaId: aplicacao,
      contaExtratoId: corrente,
    });
    expect(r.lancadas).toBe(2);

    const lista = await get(`/api/transferencias?ajusteId=${ajusteId}`);
    const aplic = lista.find((t: { valor: number }) => t.valor === 5000);
    const resg = lista.find((t: { valor: number }) => t.valor === 1200);
    expect(aplic.origem.id).toBe(corrente);
    expect(aplic.destino.id).toBe(aplicacao);
    expect(aplic.grupoOrigem).not.toBeNull();
    expect(aplic.grupoDestino).toBeNull();
    expect(resg.origem.id).toBe(aplicacao);
    expect(resg.destino.id).toBe(corrente);
    expect(resg.grupoDestino).not.toBeNull();

    const pend = (await get(`/api/conciliacao?ajusteId=${ajusteId}`)).filter((l: { grupo: unknown }) => !l.grupo);
    expect(pend).toHaveLength(0);
  });

  it('na coluna do sistema, a conta corrente vê só os lados dela', async () => {
    const sis = await get(`/api/conciliacao/lancamentos?ajusteId=${ajusteId}&contaBancariaId=${corrente}&de=2026-01-01&ate=2026-12-31`);
    const tipos = sis.map((l: { tipo: string; valor: number }) => `${l.tipo}:${l.valor}`).sort();
    expect(tipos).toEqual(['TRANSF_ENTRADA:1200', 'TRANSF_SAIDA:5000']);
  });

  it('a transferência conciliada não se exclui; desfeito o par, exclui', async () => {
    const lista = await get(`/api/transferencias?ajusteId=${ajusteId}`);
    const resg = lista.find((t: { valor: number }) => t.valor === 1200);

    const recusa = await auth(request(app).delete(`/api/transferencias/${resg.id}`));
    expect(recusa.status).toBe(422);

    const desfaz = await auth(request(app).delete(`/api/conciliacao/grupos/${resg.grupoDestino.id}`));
    expect(desfaz.status).toBe(204);
    const exclui = await auth(request(app).delete(`/api/transferencias/${resg.id}`));
    expect(exclui.status).toBe(204);

    // A linha do extrato voltou a pendente.
    const linha = (await get(`/api/conciliacao?ajusteId=${ajusteId}`)).find((l: { id: string }) => l.id === credito);
    expect(linha.grupo).toBeNull();
  });

  it('transferência manual entre fontes diferentes é recusada', async () => {
    const outra = (await criado('/api/contas-bancarias', { banco: 1, agencia: '1234', conta: '88888-2', contaTipo: 1, fonteRecursoTipo: 5 })).id;
    const r = await auth(request(app).post('/api/transferencias')).send({
      ajusteId,
      data: '2026-04-01',
      valor: 10,
      origemContaId: corrente,
      destinoContaId: outra,
    });
    // A conta da outra fonte nem é desta parceria — qualquer dos dois motivos recusa.
    expect(r.status).toBe(422);
  });

  it('o saldo sugerido separa corrente e aplicação', async () => {
    const prestacao = await criado('/api/prestacoes', { ajusteId, ano: 2026 });
    const saldos = await get(`/api/prestacoes/${prestacao.id}/disponibilidades-sugeridas`);
    const cc = saldos.find((s: { contaTipo: number }) => s.contaTipo === 1);
    const ap = saldos.find((s: { contaTipo: number }) => s.contaTipo === 2);
    // Só a aplicação de 5.000 continua lançada (o resgate foi excluído acima).
    expect(cc.saldoContabil).toBe(-5000);
    expect(ap.saldoContabil).toBe(5000);
  });
});
