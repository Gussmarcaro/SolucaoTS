import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { tenantObrigatorio } from '@/shared/contexto';
import { ConflictError } from '@/shared/errors';
import type {
  CandidatoDescrito,
  IConciliacaoRepository,
  IdsLancamentos,
  LancamentoParaGrupo,
  TransferenciaDoExtrato,
} from '@/application/conciliacao/IConciliacaoRepository';
import type { ContaResumo } from '@/application/transferencia/ITransferenciaRepository';
import { contasCadastroDoAjusteNoBanco } from './PrismaTransferenciaRepository';
import { ROTULO_SENTIDO, pareceTransferencia, sentidoDaTransferencia } from '@/core/transferencia/transferencia';
import type { ContaDoExtrato, LancamentoConciliacao, LinhaExtrato } from '@/application/conciliacao/dtos';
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
  grupo: { select: { id: true, numero: true } },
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
    grupo: row.grupo ? { id: row.grupo.id, numero: row.grupo.numero } : null,
    conciliadoEm: row.conciliadoEm ? row.conciliadoEm.toISOString() : null,
    ignorado: row.ignorado,
    observacao: row.observacao,
    sugestao: null,
    pareceTransferencia: !row.grupo && !row.ignorado && pareceTransferencia(row.descricao),
  };
}

/** Como a conta aparece na descrição da transferência. */
const rotuloConta = (c: { apelido: string | null; conta: string; contaTipo: number | null }) =>
  c.apelido || `c/ ${c.conta}${c.contaTipo === 2 ? ' (aplicação)' : ''}`;

const contaSel = { select: { id: true, banco: true, agencia: true, conta: true, contaTipo: true, apelido: true } } as const;
const transfSel = {
  id: true,
  ajusteId: true,
  data: true,
  valor: true,
  descricao: true,
  grupoOrigem: { select: { id: true, numero: true } },
  grupoDestino: { select: { id: true, numero: true } },
  origemConta: contaSel,
  destinoConta: contaSel,
} satisfies Prisma.TransferenciaContaSelect;
type TransfRow = Prisma.TransferenciaContaGetPayload<{ select: typeof transfSel }>;

/** "Aplicação · c/ 99999-1 → c/ 99999-1 (aplicação) — BB RENDE FÁCIL" */
function descreverTransferencia(t: TransfRow): string {
  const sentido = ROTULO_SENTIDO[sentidoDaTransferencia(t.origemConta.contaTipo, t.destinoConta.contaTipo)];
  const obs = t.descricao ? ` — ${t.descricao}` : '';
  return `${sentido} · ${rotuloConta(t.origemConta)} → ${rotuloConta(t.destinoConta)}${obs}`;
}

/**
 * Os lados da transferência que aparecem na coluna do sistema.
 *
 * Sem conta escolhida, os dois. Com conta, só o daquela conta — pelo **id**:
 * corrente e aplicação do Banco do Brasil têm o mesmo número, e por dígitos a
 * saída e a entrada apareceriam juntas no extrato da corrente.
 */
function ladosDaTransferencia(t: TransfRow, contaBancariaId?: string): LancamentoConciliacao[] {
  const lados: { tipo: 'TRANSF_SAIDA' | 'TRANSF_ENTRADA'; grupo: { id: string; numero: number } | null }[] = [];
  if (!contaBancariaId || t.origemConta.id === contaBancariaId) lados.push({ tipo: 'TRANSF_SAIDA', grupo: t.grupoOrigem });
  if (!contaBancariaId || t.destinoConta.id === contaBancariaId) lados.push({ tipo: 'TRANSF_ENTRADA', grupo: t.grupoDestino });
  return lados.map((l) => ({
    id: t.id,
    tipo: l.tipo,
    descricao: descreverTransferencia(t),
    valor: Number(t.valor),
    data: paraDataISO(t.data),
    grupo: l.grupo,
  }));
}

/** Prende os lados de transferência ao grupo, só se ainda estiverem livres. */
async function vincularTransferencias(
  // O client da transação tem o tipo das extensions; basta-nos o updateMany.
  tx: { transferenciaConta: Pick<typeof prisma.transferenciaConta, 'updateMany'> },
  grupoId: string,
  ids: string[],
  lado: 'SAIDA' | 'ENTRADA',
  ocupado: () => Error,
) {
  if (!ids.length) return;
  const r =
    lado === 'SAIDA'
      ? await tx.transferenciaConta.updateMany({ where: { id: { in: ids }, grupoOrigemId: null }, data: { grupoOrigemId: grupoId } })
      : await tx.transferenciaConta.updateMany({ where: { id: { in: ids }, grupoDestinoId: null }, data: { grupoDestinoId: grupoId } });
  if (r.count !== ids.length) throw ocupado();
}

/**
 * O lançamento saiu (ou entrou) nesta conta?
 *
 * Sem conta escolhida, todo lançamento serve. Com ela, a comparação é por
 * dígitos (`mesmaConta`) — o cadastro grava 1236559 onde o lançamento gravou
 * 123655-9, e o OFX do Banco do Brasil vem sem agência.
 *
 * O pagamento em fundo fixo não tem conta, e cai fora: ele nunca apareceria
 * num extrato bancário.
 */
const daConta = (alvo: ContaBancariaChave | undefined, lancamento: ContaBancariaChave): boolean =>
  !alvo || mesmaConta(alvo, lancamento);

/** "Doc. 123 — Fornecedor X", ou "Folha de pagamento" quando não há nota. */
const descreverPagamento = (doc: { numero: string; credorNome: string | null } | null) =>
  doc ? `Doc. ${doc.numero}${doc.credorNome ? ` — ${doc.credorNome}` : ''}` : 'Folha de pagamento';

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

  /**
   * As contas declaradas no ajuste — o que liga o extrato à parceria. O recorte
   * é feito em memória, no caso de uso: a comparação é por dígitos, e isso não
   * se escreve num `where` sem função no banco.
   */
  async contasDoAjuste(ajusteId: string) {
    const rows = await prisma.ajusteContaBancaria.findMany({
      where: { ajusteId },
      select: { banco: true, agencia: true, conta: true },
    });
    return rows.map((r) => ({ banco: r.banco, agencia: r.agencia, conta: r.conta }));
  }

  /**
   * As contas do extrato já importado, com a contagem de linhas. `groupBy` em
   * vez de trazer as linhas: a pergunta é "de quais contas é este extrato?".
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

  async buscarPorIds(ids: string[]): Promise<LinhaExtrato[]> {
    if (!ids.length) return [];
    const rows = await prisma.lancamentoExtrato.findMany({ where: { id: { in: ids } }, select: selecao });
    return rows.map(toDomain);
  }

  async ignorar(id: string, ignorado: boolean, observacao: string | null): Promise<LinhaExtrato> {
    const row = await prisma.lancamentoExtrato.update({
      where: { id },
      data: {
        ignorado,
        observacao,
        // O carimbo é do servidor e derivado do estado: a linha ignorada está
        // resolvida; reaberta, volta a pedir conciliação.
        conciliadoEm: ignorado ? new Date() : null,
      },
      select: selecao,
    });
    return toDomain(row);
  }

  /**
   * Pagamentos do período **ainda não conciliados**.
   *
   * `conciliacaoGrupoId: null` é o que impede sugerir duas vezes o mesmo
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
        conciliacaoGrupoId: null,
        // Dentro de um ajuste, um débito do banco só pode casar com pagamento
        // **daquela** parceria: sugerir o de outra concilia dinheiro alheio.
        ...(ajusteId ? { ajusteId } : {}),
      },
      select: { id: true, valor: true, dataPagamento: true, banco: true, agencia: true, contaCorrente: true },
    });
    return rows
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
        conciliacaoGrupoId: null,
        ...(ajusteId ? { ajusteId } : {}),
      },
      select: { id: true, valor: true, dataRepasse: true, banco: true, agencia: true, contaCorrente: true },
    });
    return rows
      .filter((r) => r.dataRepasse)
      .filter((r) => daConta(conta, { banco: r.banco, agencia: r.agencia, conta: r.contaCorrente }))
      .map((r) => ({ id: r.id, valor: Number(r.valor), data: paraDataISO(r.dataRepasse!) }));
  }

  async candidatosTransferencia(
    de: string,
    ate: string,
    ajusteId?: string,
    contaBancariaId?: string,
  ): Promise<{ saidas: CandidatoDescrito[]; entradas: CandidatoDescrito[] }> {
    const rows = await prisma.transferenciaConta.findMany({
      where: {
        data: { gte: parseDataISO(de), lte: parseDataISO(ate) },
        OR: [{ grupoOrigemId: null }, { grupoDestinoId: null }],
        ...(ajusteId ? { ajusteId } : {}),
      },
      select: transfSel,
    });
    const saidas: CandidatoDescrito[] = [];
    const entradas: CandidatoDescrito[] = [];
    for (const t of rows)
      for (const l of ladosDaTransferencia(t, contaBancariaId)) {
        if (l.grupo) continue;
        (l.tipo === 'TRANSF_SAIDA' ? saidas : entradas).push({ id: l.id, valor: l.valor, data: l.data, descricao: l.descricao });
      }
    return { saidas, entradas };
  }

  contasCadastroDoAjuste(ajusteId: string): Promise<ContaResumo[]> {
    return contasCadastroDoAjusteNoBanco(ajusteId);
  }

  async descreverLancamentos(ids: { pagamentos: string[]; receitas: string[] }) {
    const mapa = new Map<string, { descricao: string; valor: number; data: string }>();

    if (ids.pagamentos.length) {
      const rows = await prisma.pagamento.findMany({
        where: { id: { in: ids.pagamentos } },
        select: { id: true, valor: true, dataPagamento: true, documentoFiscal: { select: { numero: true, credorNome: true } } },
      });
      for (const r of rows)
        mapa.set(r.id, {
          descricao: descreverPagamento(r.documentoFiscal),
          valor: Number(r.valor),
          data: paraDataISO(r.dataPagamento),
        });
    }

    if (ids.receitas.length) {
      const rows = await prisma.receita.findMany({
        where: { id: { in: ids.receitas } },
        select: { id: true, valor: true, dataRepasse: true, tipo: true, descricao: true },
      });
      for (const r of rows)
        mapa.set(r.id, {
          descricao: r.descricao || r.tipo,
          valor: Number(r.valor),
          data: r.dataRepasse ? paraDataISO(r.dataRepasse) : '',
        });
    }

    return mapa;
  }

  /**
   * A coluna do sistema na tela: pagamentos e receitas do período, **com** o
   * par a que já pertencem. Recortada pelo ajuste e, se escolhida, pela conta.
   */
  async lancamentos(
    de: string,
    ate: string,
    ajusteId?: string,
    conta?: ContaBancariaChave,
    contaBancariaId?: string,
  ): Promise<LancamentoConciliacao[]> {
    const grupo = { select: { id: true, numero: true } } as const;
    const [pagamentos, receitas, transferencias] = await Promise.all([
      prisma.pagamento.findMany({
        where: {
          dataPagamento: { gte: parseDataISO(de), lte: parseDataISO(ate) },
          ...(ajusteId ? { ajusteId } : {}),
        },
        select: {
          id: true,
          valor: true,
          dataPagamento: true,
          banco: true,
          agencia: true,
          contaCorrente: true,
          conciliacaoGrupo: grupo,
          documentoFiscal: { select: { numero: true, credorNome: true } },
        },
      }),
      prisma.receita.findMany({
        where: {
          dataRepasse: { gte: parseDataISO(de), lte: parseDataISO(ate) },
          ...(ajusteId ? { ajusteId } : {}),
        },
        select: {
          id: true,
          valor: true,
          dataRepasse: true,
          tipo: true,
          descricao: true,
          banco: true,
          agencia: true,
          contaCorrente: true,
          conciliacaoGrupo: grupo,
        },
      }),
      prisma.transferenciaConta.findMany({
        where: {
          data: { gte: parseDataISO(de), lte: parseDataISO(ate) },
          ...(ajusteId ? { ajusteId } : {}),
        },
        select: transfSel,
      }),
    ]);

    return [
      ...transferencias.flatMap((t) => ladosDaTransferencia(t, contaBancariaId)),
      ...pagamentos
        .filter((r) => daConta(conta, { banco: r.banco, agencia: r.agencia, conta: r.contaCorrente }))
        .map((r) => ({
          id: r.id,
          tipo: 'PAGAMENTO' as const,
          descricao: descreverPagamento(r.documentoFiscal),
          valor: Number(r.valor),
          data: paraDataISO(r.dataPagamento),
          grupo: r.conciliacaoGrupo,
        })),
      ...receitas
        .filter((r) => r.dataRepasse)
        .filter((r) => daConta(conta, { banco: r.banco, agencia: r.agencia, conta: r.contaCorrente }))
        .map((r) => ({
          id: r.id,
          tipo: 'RECEITA' as const,
          descricao: r.descricao || r.tipo,
          valor: Number(r.valor),
          data: paraDataISO(r.dataRepasse!),
          grupo: r.conciliacaoGrupo,
        })),
    ].sort((a, b) => a.data.localeCompare(b.data) || a.valor - b.valor);
  }

  async lancamentosPorIds(ids: IdsLancamentos): Promise<LancamentoParaGrupo[]> {
    const idsTransf = [...new Set([...ids.transferenciasSaida, ...ids.transferenciasEntrada])];
    const [pagamentos, receitas, transferencias] = await Promise.all([
      ids.pagamentos.length
        ? prisma.pagamento.findMany({
            where: { id: { in: ids.pagamentos } },
            select: { id: true, valor: true, ajusteId: true, conciliacaoGrupoId: true },
          })
        : [],
      ids.receitas.length
        ? prisma.receita.findMany({
            where: { id: { in: ids.receitas } },
            select: { id: true, valor: true, ajusteId: true, conciliacaoGrupoId: true },
          })
        : [],
      idsTransf.length ? prisma.transferenciaConta.findMany({ where: { id: { in: idsTransf } }, select: transfSel }) : [],
    ]);
    const porId = new Map(transferencias.map((t) => [t.id, t]));
    const lado = (id: string, tipo: 'TRANSF_SAIDA' | 'TRANSF_ENTRADA'): LancamentoParaGrupo[] => {
      const t = porId.get(id);
      if (!t) return [];
      const saida = tipo === 'TRANSF_SAIDA';
      const c = saida ? t.origemConta : t.destinoConta;
      return [
        {
          id,
          tipo,
          valor: Number(t.valor),
          ajusteId: t.ajusteId,
          conciliado: !!(saida ? t.grupoOrigem : t.grupoDestino),
          conta: { banco: c.banco, agencia: c.agencia, conta: c.conta },
        },
      ];
    };
    return [
      ...ids.transferenciasSaida.flatMap((id) => lado(id, 'TRANSF_SAIDA')),
      ...ids.transferenciasEntrada.flatMap((id) => lado(id, 'TRANSF_ENTRADA')),
      ...pagamentos.map((p) => ({ id: p.id, tipo: 'PAGAMENTO' as const, valor: Number(p.valor), ajusteId: p.ajusteId, conciliado: !!p.conciliacaoGrupoId })),
      ...receitas.map((r) => ({ id: r.id, tipo: 'RECEITA' as const, valor: Number(r.valor), ajusteId: r.ajusteId, conciliado: !!r.conciliacaoGrupoId })),
    ];
  }

  /**
   * Grava o par numa transação, e **confere de novo dentro dela**.
   *
   * O caso de uso já validou, mas entre a validação e a gravação outra pessoa
   * pode ter conciliado a mesma linha. Cada `updateMany` só alcança o que ainda
   * está livre; se a contagem não fechar, a transação inteira é desfeita —
   * senão o mesmo débito ficaria em dois pares.
   */
  async criarGrupo(dados: {
    extratoIds: string[];
    pagamentoIds: string[];
    receitaIds: string[];
    transferenciaSaidaIds: string[];
    transferenciaEntradaIds: string[];
    observacao: string | null;
  }): Promise<{ id: string; numero: number }> {
    const clienteId = tenantObrigatorio('ConciliacaoGrupo');
    return prisma.$transaction(async (tx) => {
      const ultimo = await tx.conciliacaoGrupo.aggregate({ where: { clienteId }, _max: { numero: true } });
      const grupo = await tx.conciliacaoGrupo.create({
        data: { clienteId, numero: (ultimo._max.numero ?? 0) + 1, observacao: dados.observacao },
        select: { id: true, numero: true },
      });

      const ocupado = () =>
        new ConflictError('Parte do par foi conciliada por outra pessoa agora há pouco. Atualize a tela e tente de novo.');

      const ex = await tx.lancamentoExtrato.updateMany({
        where: { id: { in: dados.extratoIds }, grupoId: null, ignorado: false },
        data: { grupoId: grupo.id, conciliadoEm: new Date() },
      });
      if (ex.count !== dados.extratoIds.length) throw ocupado();

      if (dados.pagamentoIds.length) {
        const p = await tx.pagamento.updateMany({
          where: { id: { in: dados.pagamentoIds }, conciliacaoGrupoId: null },
          data: { conciliacaoGrupoId: grupo.id },
        });
        if (p.count !== dados.pagamentoIds.length) throw ocupado();
      }
      if (dados.receitaIds.length) {
        const r = await tx.receita.updateMany({
          where: { id: { in: dados.receitaIds }, conciliacaoGrupoId: null },
          data: { conciliacaoGrupoId: grupo.id },
        });
        if (r.count !== dados.receitaIds.length) throw ocupado();
      }
      await vincularTransferencias(tx, grupo.id, dados.transferenciaSaidaIds, 'SAIDA', ocupado);
      await vincularTransferencias(tx, grupo.id, dados.transferenciaEntradaIds, 'ENTRADA', ocupado);
      return grupo;
    });
  }

  /**
   * A transferência nasce e já se concilia — uma linha do extrato, um lado da
   * transferência, um par cada. Tudo numa transação: lançar metade de um lote
   * de cinquenta aplicações automáticas deixaria a pessoa sem saber quais
   * entraram.
   *
   * A linha é presa com `updateMany` condicionado a "ainda livre", como em
   * `criarGrupo`: se alguém a conciliou no meio do caminho, nada é gravado.
   */
  async lancarTransferencias(itens: TransferenciaDoExtrato[]): Promise<{ numeros: number[] }> {
    const clienteId = tenantObrigatorio('TransferenciaConta');
    return prisma.$transaction(
      async (tx) => {
        const ultimo = await tx.conciliacaoGrupo.aggregate({ where: { clienteId }, _max: { numero: true } });
        let numero = ultimo._max.numero ?? 0;
        const numeros: number[] = [];
        for (const it of itens) {
          numero += 1;
          const grupo = await tx.conciliacaoGrupo.create({
            data: { clienteId, numero, observacao: 'Transferência entre contas lançada pela conciliação' },
            select: { id: true, numero: true },
          });
          const presa = await tx.lancamentoExtrato.updateMany({
            where: { id: it.extratoId, grupoId: null, ignorado: false },
            data: { grupoId: grupo.id, conciliadoEm: new Date() },
          });
          if (presa.count !== 1)
            throw new ConflictError('Uma das linhas foi conciliada ou ignorada agora há pouco. Atualize a tela e tente de novo.');
          await tx.transferenciaConta.create({
            data: {
              clienteId,
              ajusteId: it.ajusteId,
              data: it.data,
              valor: it.valor,
              origemContaId: it.origemContaId,
              destinoContaId: it.destinoContaId,
              descricao: it.descricao,
              ...(it.lado === 'SAIDA' ? { grupoOrigemId: grupo.id } : { grupoDestinoId: grupo.id }),
            },
          });
          numeros.push(grupo.numero);
        }
        return { numeros };
      },
      // Um lote de dezenas de linhas passa dos 5 s padrão num banco remoto.
      { timeout: 60_000, maxWait: 10_000 },
    );
  }

  async desfazerGrupo(id: string): Promise<boolean> {
    // `findFirst` passa pelo recorte de órgão: grupo alheio não existe.
    const g = await prisma.conciliacaoGrupo.findFirst({ where: { id }, select: { id: true } });
    if (!g) return false;
    await prisma.$transaction([
      prisma.lancamentoExtrato.updateMany({ where: { grupoId: id }, data: { grupoId: null, conciliadoEm: null } }),
      prisma.pagamento.updateMany({ where: { conciliacaoGrupoId: id }, data: { conciliacaoGrupoId: null } }),
      prisma.receita.updateMany({ where: { conciliacaoGrupoId: id }, data: { conciliacaoGrupoId: null } }),
      prisma.transferenciaConta.updateMany({ where: { grupoOrigemId: id }, data: { grupoOrigemId: null } }),
      prisma.transferenciaConta.updateMany({ where: { grupoDestinoId: id }, data: { grupoDestinoId: null } }),
      prisma.conciliacaoGrupo.delete({ where: { id } }),
    ]);
    return true;
  }
}
