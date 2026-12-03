import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { tenantObrigatorio } from '@/shared/contexto';
import type { IConciliacaoRepository } from '@/application/conciliacao/IConciliacaoRepository';
import type { ConciliarDTO, ContaDoExtrato, LinhaExtrato } from '@/application/conciliacao/dtos';
import type { LancamentoOfx, TipoLancamentoExtrato } from '@/infrastructure/parsers/parseOfx';
import type { Candidato } from '@/core/conciliacao/sugerir';
import { paraDataISO, parseDataISO } from '@/shared/datas';
import { mesmaConta, type ContaBancariaChave } from '@/core/conciliacao/contas';

const selecao = {
  id: true,
  banco: true,
  agencia: true,
  conta: true,
  fitId: true,
  data: true,
  valor: true,
  tipo: true,
  descricao: true,
  pagamentoId: true,
  receitaId: true,
  conciliadoEm: true,
  ignorado: true,
  observacao: true,
} satisfies Prisma.LancamentoExtratoSelect;

type Row = Prisma.LancamentoExtratoGetPayload<{ select: typeof selecao }>;

function toDomain(row: Row): LinhaExtrato {
  return {
    id: row.id,
    banco: row.banco,
    agencia: row.agencia,
    conta: row.conta,
    fitId: row.fitId,
    data: paraDataISO(row.data),
    valor: Number(row.valor),
    tipo: row.tipo as TipoLancamentoExtrato,
    descricao: row.descricao,
    pagamentoId: row.pagamentoId,
    receitaId: row.receitaId,
    conciliadoEm: row.conciliadoEm ? row.conciliadoEm.toISOString() : null,
    ignorado: row.ignorado,
    observacao: row.observacao,
    sugestao: null,
  };
}

/**
 * O lançamento saiu (ou entrou) nesta conta?
 *
 * Sem conta escolhida, todo lançamento serve. Com ela, a comparação é por
 * digitos -- o cadastro grava 1236559 onde o lancamento gravou 123655-9, e a
 * agencia vem 0001 de um lado e 1 do outro. Comparacao literal perderia
 * exatamente as linhas que a conciliacao existe para encontrar.
 *
 * O pagamento em fundo fixo nao tem conta, e cai fora: ele nunca apareceria
 * num extrato bancario.
 */
const daConta = (alvo: ContaBancariaChave | undefined, lancamento: ContaBancariaChave): boolean =>
  !alvo || mesmaConta(alvo, lancamento);

export class PrismaConciliacaoRepository implements IConciliacaoRepository {
  /**
   * Grava as linhas novas, ignorando as que já existem.
   *
   * `createMany` com `skipDuplicates`: a chave única por conta + FITID faz o
   * trabalho, numa ida ao banco em vez de uma consulta por linha. Reimportar um
   * extrato de 300 transações é operação comum, e conferir uma a uma custaria
   * 300 idas para não gravar nada.
   *
   * O `clienteId` vai **explícito** em cada linha. A extension de auditoria
   * também o carimba, mas quem obriga é o tipo: sem o campo isto não compila,
   * e era justamente aqui que o carimbo automático não chegava — o hook de
   * `createMany` só preenchia o autor, e o extrato inteiro entrava sem órgão.
   */
  async importar(
    conta: { banco: number | null; agencia: string | null; conta: string | null },
    lancamentos: LancamentoOfx[],
  ): Promise<{ novas: number; repetidas: number }> {
    /*
     * A chave única NÃO basta quando o extrato vem sem agência.
     *
     * O OFX do Banco do Brasil não traz `BRANCHID`, então `agencia` é nula —
     * e no Postgres `NULL` nunca conflita com `NULL`. O `@@unique` deixava
     * passar a mesma transação a cada reimportação, e o `skipDuplicates` não
     * tinha o que pular: um extrato reimportado três vezes virou quatro cópias
     * de cada linha, e só a primeira ganhava sugestão de par.
     *
     * Por isso os FITIDs que já existem nesta conta são procurados antes, com
     * `agencia: null` virando `IS NULL` na consulta, e repetidos dentro do
     * próprio arquivo também são descartados. A chave única continua valendo
     * por cima para quem traz a agência.
     */
    const clienteId = tenantObrigatorio('LancamentoExtrato');
    const existentes = new Set(
      (
        await prisma.lancamentoExtrato.findMany({
          where: {
            clienteId,
            banco: conta.banco,
            agencia: conta.agencia ?? null,
            conta: conta.conta,
            fitId: { in: [...new Set(lancamentos.map((l) => l.fitId))] },
          },
          select: { fitId: true },
        })
      ).map((r) => r.fitId),
    );
    const vistos = new Set<string>();
    const novos = lancamentos.filter((l) => {
      if (existentes.has(l.fitId) || vistos.has(l.fitId)) return false;
      vistos.add(l.fitId);
      return true;
    });

    const { count } = await prisma.lancamentoExtrato.createMany({
      data: novos.map((l) => ({
        clienteId,
        banco: conta.banco,
        agencia: conta.agencia,
        conta: conta.conta,
        fitId: l.fitId,
        data: parseDataISO(l.data),
        valor: l.valor,
        tipo: l.tipo,
        descricao: l.descricao,
      })),
      skipDuplicates: true,
    });
    return { novas: count, repetidas: lancamentos.length - count };
  }

  async listar(filtros: { de?: string; ate?: string }): Promise<LinhaExtrato[]> {
    const data: Prisma.DateTimeFilter = {};
    if (filtros.de) data.gte = parseDataISO(filtros.de);
    if (filtros.ate) data.lte = parseDataISO(filtros.ate);

    const rows = await prisma.lancamentoExtrato.findMany({
      where: Object.keys(data).length ? { data } : undefined,
      select: selecao,
      orderBy: [{ data: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toDomain);
  }

  /**
   * As contas declaradas no ajuste — o que liga o extrato à parceria.
   *
   * O recorte é feito **em memória**, no caso de uso, e não numa cláusula SQL:
   * a comparação é por dígitos (agência `0001` e `1`, conta `123655-9` e
   * `1236559` são a mesma), e isso não se escreve em `where` sem função no
   * banco. O volume permite — um período de extrato são dezenas de linhas, e a
   * consulta já é recortada por data e por órgão.
   */
  /**
   * A conta do cadastro, para conciliar uma de cada vez.
   *
   * Parte de `contaBancaria`, que é raiz de tenant e sai recortada pela
   * extension: id de outro órgão simplesmente não existe.
   */
  async contaPorId(contaBancariaId: string): Promise<ContaBancariaChave | null> {
    const c = await prisma.contaBancaria.findFirst({
      where: { id: contaBancariaId },
      select: { banco: true, agencia: true, conta: true },
    });
    return c ? { banco: c.banco, agencia: c.agencia, conta: c.conta } : null;
  }

  async contasDoAjuste(ajusteId: string) {
    const rows = await prisma.ajusteContaBancaria.findMany({
      where: { ajusteId },
      select: { banco: true, agencia: true, conta: true },
    });
    return rows.map((r) => ({ banco: r.banco, agencia: r.agencia, conta: r.conta }));
  }

  /**
   * As contas do extrato já importado, com a contagem de linhas.
   *
   * `groupBy` em vez de trazer as linhas: a pergunta é "de quais contas é este
   * extrato?", e um ano de movimento são milhares de linhas para responder o
   * que o banco resume em três.
   */
  async contasDoExtrato(filtros: { de?: string; ate?: string }): Promise<ContaDoExtrato[]> {
    const data: Prisma.DateTimeFilter = {};
    if (filtros.de) data.gte = parseDataISO(filtros.de);
    if (filtros.ate) data.lte = parseDataISO(filtros.ate);

    const rows = await prisma.lancamentoExtrato.groupBy({
      by: ['banco', 'agencia', 'conta'],
      where: Object.keys(data).length ? { data } : undefined,
      _count: { _all: true },
    });

    return rows
      .map((r) => ({ banco: r.banco, agencia: r.agencia, conta: r.conta, linhas: r._count._all }))
      .sort((a, b) => b.linhas - a.linhas);
  }

  async buscarPorId(id: string): Promise<LinhaExtrato | null> {
    const row = await prisma.lancamentoExtrato.findUnique({ where: { id }, select: selecao });
    return row ? toDomain(row) : null;
  }

  async conciliar(id: string, dados: ConciliarDTO): Promise<LinhaExtrato> {
    const row = await prisma.lancamentoExtrato.update({
      where: { id },
      data: {
        pagamentoId: dados.pagamentoId ?? null,
        receitaId: dados.receitaId ?? null,
        ignorado: dados.ignorado ?? false,
        observacao: dados.observacao ?? null,
        // O carimbo é do servidor e derivado do estado: conciliado é ter par ou
        // ter sido ignorado. Recebê-lo do cliente deixaria gravar "conciliado
        // em" numa linha sem par nenhum.
        conciliadoEm:
          dados.pagamentoId || dados.receitaId || dados.ignorado ? new Date() : null,
      },
      select: selecao,
    });
    return toDomain(row);
  }

  /**
   * Pagamentos do período **ainda não conciliados**.
   *
   * O `extrato: { none: {} }` é o que impede sugerir duas vezes o mesmo
   * pagamento em importações diferentes — sem ele, o mesmo dinheiro seria
   * conciliado em dois meses seguidos e a conta fecharia por engano.
   */
  async candidatosPagamento(
    de: string,
    ate: string,
    ajusteId?: string,
    conta?: ContaBancariaChave,
  ): Promise<Candidato[]> {
    const rows = await prisma.pagamento.findMany({
      where: {
        dataPagamento: { gte: parseDataISO(de), lte: parseDataISO(ate) },
        lancamentosExtrato: { none: {} },
        // Dentro de um ajuste, um débito do banco só pode casar com pagamento
        // **daquela** parceria: sugerir o de outra concilia dinheiro alheio.
        ...(ajusteId ? { ajusteId } : {}),
      },
      select: {
        id: true,
        valor: true,
        dataPagamento: true,
        banco: true,
        agencia: true,
        contaCorrente: true,
      },
    });
    return rows
      // O recorte por conta é **em memória**, de propósito: o cadastro grava
      // "1236559" onde o lançamento gravou "123655-9", e a agência vem "0001"
      // de um lado e "1" do outro. Um "where" literal perderia exatamente as
      // linhas que a conciliação existe para encontrar.
      .filter((r) => daConta(conta, { banco: r.banco, agencia: r.agencia, conta: r.contaCorrente }))
      .map((r) => ({ id: r.id, valor: Number(r.valor), data: paraDataISO(r.dataPagamento) }));
  }

  async candidatosReceita(
    de: string,
    ate: string,
    ajusteId?: string,
    conta?: ContaBancariaChave,
  ): Promise<Candidato[]> {
    const rows = await prisma.receita.findMany({
      where: {
        dataRepasse: { gte: parseDataISO(de), lte: parseDataISO(ate) },
        lancamentosExtrato: { none: {} },
        ...(ajusteId ? { ajusteId } : {}),
      },
      select: { id: true, valor: true, dataRepasse: true, banco: true, agencia: true, contaCorrente: true },
    });
    return rows
      .filter((r) => r.dataRepasse)
      .filter((r) => daConta(conta, { banco: r.banco, agencia: r.agencia, conta: r.contaCorrente }))
      .map((r) => ({ id: r.id, valor: Number(r.valor), data: paraDataISO(r.dataRepasse!) }));
  }

  async descreverLancamentos(ids: { pagamentos: string[]; receitas: string[] }) {
    const mapa = new Map<string, { descricao: string; valor: number; data: string }>();

    if (ids.pagamentos.length) {
      const rows = await prisma.pagamento.findMany({
        where: { id: { in: ids.pagamentos } },
        select: {
          id: true,
          valor: true,
          dataPagamento: true,
          documentoFiscal: { select: { numero: true, credorNome: true } },
        },
      });
      for (const r of rows) {
        const doc = r.documentoFiscal;
        mapa.set(r.id, {
          // Sem documento é a folha (nº 9999 no envio) — e dizer "Folha de
          // pagamento" é o que permite reconhecê-la no extrato.
          descricao: doc
            ? `Doc. ${doc.numero}${doc.credorNome ? ` — ${doc.credorNome}` : ''}`
            : 'Folha de pagamento',
          valor: Number(r.valor),
          data: paraDataISO(r.dataPagamento),
        });
      }
    }

    if (ids.receitas.length) {
      const rows = await prisma.receita.findMany({
        where: { id: { in: ids.receitas } },
        select: { id: true, valor: true, dataRepasse: true, tipo: true, descricao: true },
      });
      for (const r of rows) {
        mapa.set(r.id, {
          descricao: r.descricao || r.tipo,
          valor: Number(r.valor),
          data: r.dataRepasse ? paraDataISO(r.dataRepasse) : '',
        });
      }
    }

    return mapa;
  }
}
