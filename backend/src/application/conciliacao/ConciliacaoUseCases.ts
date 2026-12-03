import type { IConciliacaoRepository, TransferenciaDoExtrato } from './IConciliacaoRepository';
import type {
  ConciliarDTO,
  ContaDoExtrato,
  CriarGrupoDTO,
  LancarTransferenciasDTO,
  LancamentoConciliacao,
  LancamentoPendente,
  LinhaExtrato,
  ResultadoImportacaoOfx,
} from './dtos';
import { motivoRecusa, type TipoLancamentoGrupo } from '@/core/conciliacao/grupo';
import { parseOfx } from '@/infrastructure/parsers/parseOfx';
import { sugerirConciliacao, JANELA_DIAS } from '@/core/conciliacao/sugerir';
import { ehDoAjuste, mesmaConta } from '@/core/conciliacao/contas';
import { contaDaLinha, errosDaTransferencia } from '@/core/transferencia/transferencia';
import { parseDataISO } from '@/shared/datas';
import { BusinessError, NotFoundError } from '@/shared/errors';

/** Desloca uma data ISO em dias — a folga da janela de sugestão. */
function deslocar(iso: string, dias: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/**
 * Conciliação bancária.
 *
 * É a única ferramenta do sistema que compara o que foi **lançado** com o que
 * de fato **aconteceu na conta**. Todo o resto — plano, cronograma, prestação —
 * confia no que alguém digitou; aqui o banco é a testemunha.
 *
 * Por isso ela revela duas coisas que nenhuma outra tela revela: o que saiu da
 * conta e ninguém lançou, e o que foi lançado duas vezes.
 */
export class ConciliacaoUseCases {
  constructor(private readonly repo: IConciliacaoRepository) {}

  async importar(buffer: Buffer): Promise<ResultadoImportacaoOfx> {
    const extrato = parseOfx(buffer);

    if (!extrato.lancamentos.length)
      throw new BusinessError(
        extrato.erros[0] ?? 'Nenhuma transação encontrada no arquivo.',
      );

    const { novas, repetidas } = await this.repo.importar(
      { banco: extrato.banco, agencia: extrato.agencia, conta: extrato.conta },
      extrato.lancamentos,
    );

    return {
      banco: extrato.banco,
      agencia: extrato.agencia,
      conta: extrato.conta,
      periodo: { inicial: extrato.dataInicial, final: extrato.dataFinal },
      lidas: extrato.lancamentos.length,
      novas,
      repetidas,
      // Os erros de linha não impedem a importação: um extrato de 200 linhas
      // com uma defeituosa é melhor importado com 199 do que recusado inteiro.
      erros: extrato.erros,
    };
  }

  /**
   * As linhas do período, cada uma com a sugestão de par quando há uma só.
   *
   * A sugestão é calculada aqui e não gravada: os lançamentos mudam, e uma
   * sugestão guardada apontaria para um pagamento já corrigido ou excluído.
   */
  /**
   * De quais contas é o extrato já importado.
   *
   * Serve a uma pergunta só, e ela nasce de um caso real: o usuário importou
   * 20 transações com sucesso e a lista continuou vazia, dizendo "extrato
   * ainda não importado". O extrato era do banco 461, conta 65260077; o ajuste
   * em execução declara outras três. O recorte estava certo — a tela é que não
   * tinha como dizer isso.
   */
  async contasDoExtrato(filtros: { de?: string; ate?: string }): Promise<ContaDoExtrato[]> {
    return this.repo.contasDoExtrato(filtros);
  }

  async listar(filtros: {
    de?: string;
    ate?: string;
    ajusteId?: string;
    contaBancariaId?: string;
  }): Promise<LinhaExtrato[]> {
    const todas = await this.repo.listar(filtros);

    /*
     * Uma conta de cada vez — quando a tela escolhe uma.
     *
     * Um ajuste costuma ter várias contas (uma por fonte de recurso), e o
     * extrato é sempre de uma só: sem este recorte, o movimento das três
     * contas do convênio era confrontado com o extrato de uma delas, e o que
     * não casava parecia pendência.
     *
     * Conta que não existe (ou de outro órgão) devolve nulo, e aí **nada é
     * recortado**: é o mesmo critério do ajuste sem conta declarada — mostrar
     * demais é recuperável olhando, mostrar de menos não é.
     */
    const conta = filtros.contaBancariaId
      ? ((await this.repo.contaPorId(filtros.contaBancariaId)) ?? undefined)
      : undefined;

    /*
     * Dentro de um ajuste, só as linhas das **contas dele**.
     *
     * O extrato não tem ajuste — tem banco, agência e conta por extenso. A
     * ligação é feita comparando números, e por dígitos (`ehDoAjuste`), porque
     * o OFX traz `123655-9` onde o cadastro traz `1236559` e a agência vem
     * `0001` num lado e `1` no outro. Comparar texto cru esconderia o extrato
     * inteiro sem dizer por quê — o modo de falhar que esta tela já teve uma
     * vez.
     *
     * Ajuste sem conta declarada continua vendo tudo: recortar por um conjunto
     * vazio deixaria o usuário sem conciliação e sem explicação.
     */
    const doAjuste = filtros.ajusteId
      ? await this.recortarPorContas(todas, filtros.ajusteId)
      : todas;

    const linhas = conta ? doAjuste.filter((l) => ehDoAjuste(l, [conta])) : doAjuste;

    const pendentes = linhas.filter((l) => !l.grupo && !l.ignorado);
    if (!pendentes.length) return linhas;

    // A janela de busca é a do extrato mais a folga da compensação bancária.
    const datas = pendentes.map((l) => l.data).sort();
    const de = deslocar(datas[0], -JANELA_DIAS);
    const ate = deslocar(datas[datas.length - 1], JANELA_DIAS);

    const [pagamentos, receitas, transf] = await Promise.all([
      this.repo.candidatosPagamento(de, ate, filtros.ajusteId, conta),
      this.repo.candidatosReceita(de, ate, filtros.ajusteId, conta),
      this.repo.candidatosTransferencia(de, ate, filtros.ajusteId, conta ? filtros.contaBancariaId : undefined),
    ]);

    const descricoes = await this.repo.descreverLancamentos({
      pagamentos: pagamentos.map((p) => p.id),
      receitas: receitas.map((r) => r.id),
    });

    /*
     * A transferência também é candidata: o débito do "BB Rende Fácil" casa
     * com a saída de uma aplicação lançada na aba de Transferências. O tipo
     * vai junto de cada candidato, porque o mesmo id de transferência pode
     * estar dos dois lados e o par precisa saber qual.
     */
    type Tipado = { id: string; valor: number; data: string; tipo: TipoLancamentoGrupo; descricao: string };
    const comTipo = (lista: { id: string; valor: number; data: string }[], tipo: TipoLancamentoGrupo): Tipado[] =>
      lista.map((c) => ({ ...c, tipo, descricao: descricoes.get(c.id)?.descricao ?? '' }));
    const debitos: Tipado[] = [
      ...comTipo(pagamentos, 'PAGAMENTO'),
      ...transf.saidas.map((c) => ({ ...c, tipo: 'TRANSF_SAIDA' as const })),
    ];
    const creditos: Tipado[] = [
      ...comTipo(receitas, 'RECEITA'),
      ...transf.entradas.map((c) => ({ ...c, tipo: 'TRANSF_ENTRADA' as const })),
    ];
    const chave = (c: Tipado) => `${c.tipo}:${c.id}`;

    /*
     * Um candidato só pode ser sugerido uma vez.
     *
     * Duas linhas do extrato com o mesmo valor apontariam para o mesmo
     * pagamento, e aceitar as duas concilia o mesmo dinheiro em dobro. Quem já
     * foi sugerido sai do conjunto — e a segunda linha fica sem sugestão, que é
     * a resposta honesta.
     */
    const usados = new Set<string>();

    return linhas.map((l) => {
      if (l.grupo || l.ignorado) return l;

      // Débito casa com o que sai; crédito, com o que entra. O dinheiro tem direção.
      const universo = (l.tipo === 'DEBITO' ? debitos : creditos).filter((c) => !usados.has(chave(c)));
      const achado = sugerirConciliacao({ valor: l.valor, data: l.data }, universo) as Tipado | null;
      if (!achado) return l;

      usados.add(chave(achado));
      return {
        ...l,
        sugestao: {
          id: achado.id,
          tipo: achado.tipo,
          descricao: achado.descricao,
          valor: achado.valor,
          data: achado.data,
        },
      };
    });
  }

  /** As linhas do extrato que são de uma conta declarada no ajuste. */
  private async recortarPorContas(linhas: LinhaExtrato[], ajusteId: string) {
    const contas = await this.repo.contasDoAjuste(ajusteId);
    return linhas.filter((l) => ehDoAjuste(l, contas));
  }

  /**
   * O que o sistema lançou e o banco ainda não confirmou.
   *
   * **O outro lado da conciliação.** A tela nasceu olhando do banco para dentro
   * — "esta linha do extrato tem par?" —, pergunta que só existe depois de
   * importar o OFX. Antes disso a aba ficava vazia, dizendo "nenhum extrato
   * importado", como se não houvesse nada a conciliar. Mas há: o pagamento que
   * nunca aparece no extrato é ou lançamento que não aconteceu, ou débito que
   * não saiu — as duas coisas que a conciliação existe para descobrir.
   *
   * Não há consulta nova: `candidatosPagamento` e `candidatosReceita` já
   * respondem exatamente "lançamentos sem conciliação no período", porque é
   * disso que a sugestão precisa. Aqui elas passaram a servir também à tela.
   */
  async pendentes(filtros: {
    de: string;
    ate: string;
    ajusteId?: string;
    contaBancariaId?: string;
  }): Promise<LancamentoPendente[]> {
    // O mesmo recorte da listagem: o que esta conta lançou e o banco ainda não
    // confirmou. Sem ele, a seção mostraria o pagamento de outra conta como se
    // faltasse no extrato que está à vista.
    const conta = filtros.contaBancariaId
      ? ((await this.repo.contaPorId(filtros.contaBancariaId)) ?? undefined)
      : undefined;

    const [pagamentos, receitas] = await Promise.all([
      this.repo.candidatosPagamento(filtros.de, filtros.ate, filtros.ajusteId, conta),
      this.repo.candidatosReceita(filtros.de, filtros.ate, filtros.ajusteId, conta),
    ]);

    const descricoes = await this.repo.descreverLancamentos({
      pagamentos: pagamentos.map((p) => p.id),
      receitas: receitas.map((r) => r.id),
    });

    const linha = (c: { id: string; valor: number; data: string }, tipo: 'PAGAMENTO' | 'RECEITA') => ({
      id: c.id,
      tipo,
      descricao: descricoes.get(c.id)?.descricao ?? (tipo === 'PAGAMENTO' ? 'Pagamento' : 'Receita'),
      valor: c.valor,
      data: c.data,
    });

    return [
      ...pagamentos.map((p) => linha(p, 'PAGAMENTO' as const)),
      ...receitas.map((r) => linha(r, 'RECEITA' as const)),
      // Do mais recente para o mais antigo, como o extrato: o que acabou de ser
      // lançado é o que ainda pode não ter compensado.
    ].sort((a, b) => b.data.localeCompare(a.data) || b.valor - a.valor);
  }

  /**
   * A coluna do sistema: os pagamentos e receitas do período, conciliados ou
   * não, cada um com o número do par a que pertence.
   *
   * Sem período escolhido, a janela é a do extrato do ajuste (com a folga da
   * compensação bancária) e, sem extrato, o exercício corrente — a mesma
   * unidade do resto do sistema.
   */
  async lancamentos(filtros: {
    de?: string;
    ate?: string;
    ajusteId?: string;
    contaBancariaId?: string;
  }): Promise<LancamentoConciliacao[]> {
    const conta = filtros.contaBancariaId
      ? ((await this.repo.contaPorId(filtros.contaBancariaId)) ?? undefined)
      : undefined;

    let { de, ate } = filtros;
    if (!de || !ate) {
      const linhas = await this.listarSemSugestao(filtros);
      const datas = linhas.map((l) => l.data).sort();
      const exercicio = new Date().getUTCFullYear();
      de ||= datas.length ? deslocar(datas[0], -JANELA_DIAS) : `${exercicio}-01-01`;
      ate ||= datas.length ? deslocar(datas[datas.length - 1], JANELA_DIAS) : `${exercicio}-12-31`;
    }
    return this.repo.lancamentos(de, ate, filtros.ajusteId, conta, conta ? filtros.contaBancariaId : undefined);
  }

  /** As linhas do extrato no recorte da tela, sem calcular sugestão. */
  private async listarSemSugestao(filtros: { de?: string; ate?: string; ajusteId?: string; contaBancariaId?: string }) {
    const todas = await this.repo.listar(filtros);
    const doAjuste = filtros.ajusteId ? await this.recortarPorContas(todas, filtros.ajusteId) : todas;
    const conta = filtros.contaBancariaId
      ? ((await this.repo.contaPorId(filtros.contaBancariaId)) ?? undefined)
      : undefined;
    return conta ? doAjuste.filter((l) => ehDoAjuste(l, [conta])) : doAjuste;
  }

  /**
   * Cria um par de conciliação de muitos para muitos.
   *
   * Três conferências antes de gravar, e nesta ordem:
   * 1. **tudo existe e é do órgão** (o recorte de tenant faz o id alheio sumir);
   * 2. **tudo é deste ajuste** — as linhas, pelas contas declaradas; os
   *    lançamentos, pelo `ajusteId`. Conciliar com o pagamento de outra
   *    parceria fecharia a conta com dinheiro alheio;
   * 3. **a regra do grupo** (`motivoRecusa`): nada reaproveitado, somas iguais
   *    no centavo.
   */
  async criarGrupo(dados: CriarGrupoDTO, ajusteId?: string): Promise<{ id: string; numero: number }> {
    const limpar = (v?: string[]) => [...new Set((v ?? []).map((s) => String(s).trim()).filter(Boolean))];
    const extratoIds = limpar(dados.extratoIds);
    const pagamentoIds = limpar(dados.pagamentoIds);
    const receitaIds = limpar(dados.receitaIds);
    const transferenciaSaidaIds = limpar(dados.transferenciaSaidaIds);
    const transferenciaEntradaIds = limpar(dados.transferenciaEntradaIds);

    const [linhas, lancs] = await Promise.all([
      this.repo.buscarPorIds(extratoIds),
      this.repo.lancamentosPorIds({
        pagamentos: pagamentoIds,
        receitas: receitaIds,
        transferenciasSaida: transferenciaSaidaIds,
        transferenciasEntrada: transferenciaEntradaIds,
      }),
    ]);
    if (linhas.length !== extratoIds.length) throw new NotFoundError('Linha do extrato não encontrada.');
    if (lancs.length !== pagamentoIds.length + receitaIds.length + transferenciaSaidaIds.length + transferenciaEntradaIds.length)
      throw new NotFoundError('Lançamento do sistema não encontrado.');

    /*
     * O lado da transferência só se confirma no extrato da **sua** conta: a
     * saída no da origem, a entrada no do destino. O sinal já impede casar um
     * débito com uma entrada; isto impede casar o débito de uma conta com a
     * saída de outra, que somaria igual e conciliaria o extrato errado.
     */
    for (const l of lancs)
      if (l.conta && linhas.some((x) => !mesmaConta(x, l.conta!)))
        throw new BusinessError(
          l.tipo === 'TRANSF_SAIDA'
            ? 'A saída da transferência só se concilia com o extrato da conta de origem.'
            : 'A entrada da transferência só se concilia com o extrato da conta de destino.',
        );

    if (ajusteId) {
      if (lancs.some((l) => l.ajusteId !== ajusteId))
        throw new BusinessError('Há lançamento de outra parceria na seleção. Só se concilia o que é deste ajuste.');
      const contas = await this.repo.contasDoAjuste(ajusteId);
      if (linhas.some((l) => !ehDoAjuste(l, contas)))
        throw new BusinessError('Há linha de extrato de uma conta que este ajuste não declara.');
    }

    const motivo = motivoRecusa(
      linhas.map((l) => ({ id: l.id, valor: l.valor, conciliado: !!l.grupo, ignorado: l.ignorado })),
      lancs.map((l) => ({ id: l.id, tipo: l.tipo, valor: l.valor, conciliado: l.conciliado })),
    );
    if (motivo) throw new BusinessError(motivo);

    return this.repo.criarGrupo({
      extratoIds,
      pagamentoIds,
      receitaIds,
      transferenciaSaidaIds,
      transferenciaEntradaIds,
      observacao: dados.observacao?.trim() || null,
    });
  }

  /**
   * "Lançar como transferência": a linha do extrato vira a transferência e já
   * sai conciliada com ela.
   *
   * É o caminho do "BB Rende Fácil": dezenas de débitos e créditos por mês, um
   * de cada lado da mesma conta, que ninguém vai redigitar numa outra tela. A
   * pessoa marca as linhas, escolhe a outra ponta (a aplicação) e confirma.
   *
   * - **Débito** sai da conta do extrato para a contrapartida (aplicação);
   * - **crédito** faz o caminho inverso (resgate).
   *
   * As mesmas regras da aba de Transferências valem aqui (`errosDaTransferencia`):
   * as duas contas da parceria, a mesma fonte, valor positivo. A conta do
   * extrato é deduzida dos dígitos (`contaDaLinha`) — corrente e aplicação têm o
   * mesmo número, e a conta do filtro da tela ou o tipo corrente desempatam.
   */
  async lancarTransferencias(dto: LancarTransferenciasDTO, ajusteId?: string): Promise<{ lancadas: number; numeros: number[] }> {
    if (!ajusteId) throw new BusinessError('Escolha a parceria: a transferência é entre contas de um ajuste.');
    const extratoIds = [...new Set((dto.extratoIds ?? []).map(String).filter(Boolean))];
    if (!extratoIds.length) throw new BusinessError('Escolha ao menos uma linha do extrato.');

    const [linhas, contas] = await Promise.all([
      this.repo.buscarPorIds(extratoIds),
      this.repo.contasCadastroDoAjuste(ajusteId),
    ]);
    if (linhas.length !== extratoIds.length) throw new NotFoundError('Linha do extrato não encontrada.');
    if (!contas.length)
      throw new BusinessError(
        'Esta parceria não declara contas do cadastro. Declare a conta corrente e a de aplicação em Ajuste → Fontes de Recursos e Contas.',
      );

    const contrapartida = contas.find((c) => c.id === dto.contrapartidaContaId) ?? null;
    if (!contrapartida) throw new BusinessError('Escolha a outra conta da transferência (a aplicação, quando o extrato é da corrente).');

    const itens: TransferenciaDoExtrato[] = [];
    for (const l of linhas) {
      if (l.grupo) throw new BusinessError(`A linha "${l.descricao}" já está conciliada (P${l.grupo.numero}).`);
      if (l.ignorado) throw new BusinessError(`A linha "${l.descricao}" está ignorada. Reabra-a antes.`);

      const doExtrato = contaDaLinha(l, contas, dto.contaExtratoId);
      if (!doExtrato)
        throw new BusinessError(
          'Não consegui identificar de qual conta do cadastro é este extrato. Escolha a conta no filtro "Conta bancária" e tente de novo.',
        );

      const saida = l.valor < 0;
      const origem = saida ? doExtrato : contrapartida;
      const destino = saida ? contrapartida : doExtrato;
      const erros = errosDaTransferencia({ data: l.data, valor: Math.abs(l.valor), origem, destino }, contas);
      if (erros.length) throw new BusinessError(erros.join(' '));

      itens.push({
        extratoId: l.id,
        ajusteId,
        origemContaId: origem.id,
        destinoContaId: destino.id,
        data: parseDataISO(l.data),
        valor: Math.round(Math.abs(l.valor) * 100) / 100,
        descricao: l.descricao,
        lado: saida ? 'SAIDA' : 'ENTRADA',
      });
    }

    const { numeros } = await this.repo.lancarTransferencias(itens);
    return { lancadas: numeros.length, numeros };
  }

  /** Desfaz o par inteiro: as linhas e os lançamentos voltam a pendentes. */
  async desfazerGrupo(id: string): Promise<void> {
    if (!(await this.repo.desfazerGrupo(id))) throw new NotFoundError('Par de conciliação não encontrado.');
  }

  /**
   * Confirma de uma vez os pares que o sistema sugeriu.
   *
   * **Não é conciliação automática.** A tela manda os ids das linhas que a
   * pessoa está vendo com sugestão; o servidor **recalcula** a sugestão de cada
   * uma (os lançamentos podem ter mudado desde que a tela abriu) e só concilia
   * a que ainda tem exatamente um par. O resto fica para a mão, e a resposta
   * diz quantas foram e por que as outras não.
   */
  async conciliarSugeridas(
    extratoIds: string[],
    filtros: { de?: string; ate?: string; ajusteId?: string; contaBancariaId?: string },
  ): Promise<{ conciliadas: number; recusadas: string[] }> {
    const pedidas = new Set(extratoIds.map(String));
    const linhas = (await this.listar(filtros)).filter((l) => pedidas.has(l.id) && l.sugestao);
    let conciliadas = 0;
    const recusadas: string[] = [];
    for (const l of linhas) {
      try {
        const id = [l.sugestao!.id];
        const campo = {
          PAGAMENTO: 'pagamentoIds',
          RECEITA: 'receitaIds',
          TRANSF_SAIDA: 'transferenciaSaidaIds',
          TRANSF_ENTRADA: 'transferenciaEntradaIds',
        }[l.sugestao!.tipo];
        await this.criarGrupo({ extratoIds: [l.id], [campo]: id }, filtros.ajusteId);
        conciliadas++;
      } catch (e) {
        recusadas.push(`${l.descricao}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    return { conciliadas, recusadas };
  }

  /**
   * Ignora, reabre ou desfaz uma linha — e mantém a chamada da tela antiga.
   *
   * Com `pagamentoId`/`receitaId`, vira um par 1:1 (o caminho de antes do
   * grupo). Sem eles e com `ignorado: false`, a linha que estiver num par tem
   * o **par inteiro** desfeito: não existe meio par.
   */
  async conciliar(id: string, dados: ConciliarDTO, ajusteId?: string): Promise<LinhaExtrato> {
    const linha = await this.repo.buscarPorId(id);
    if (!linha) throw new NotFoundError('Lançamento do extrato não encontrado.');

    const pagamentoId = dados.pagamentoId?.trim() || null;
    const receitaId = dados.receitaId?.trim() || null;
    if (pagamentoId || receitaId) {
      await this.criarGrupo(
        { extratoIds: [id], pagamentoIds: pagamentoId ? [pagamentoId] : [], receitaIds: receitaId ? [receitaId] : [] },
        ajusteId,
      );
      return (await this.repo.buscarPorId(id))!;
    }

    const ignorado = dados.ignorado ?? false;
    if (linha.grupo) {
      if (ignorado) throw new BusinessError('Esta linha está num par de conciliação. Desfaça o par antes de ignorá-la.');
      await this.repo.desfazerGrupo(linha.grupo.id);
      return (await this.repo.buscarPorId(id))!;
    }
    return this.repo.ignorar(id, ignorado, dados.observacao?.trim() || null);
  }
}
