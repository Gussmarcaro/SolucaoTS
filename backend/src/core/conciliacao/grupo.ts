/**
 * O grupo de conciliação: quando um conjunto de linhas do extrato e um conjunto
 * de lançamentos do sistema são o mesmo dinheiro.
 *
 * **De muitos para muitos.** A conciliação de antes era 1:1 (uma linha do
 * extrato, um lançamento), e os casos do dia a dia não cabem nisso:
 *
 * - a TED que paga duas notas (1 linha do extrato × 2 pagamentos);
 * - a folha lançada como um pagamento e paga em vários PIX (n × 1);
 * - a transferência que soma três receitas (1 × 3);
 * - a aplicação automática (BB Rende Fácil), que não é pagamento nem receita:
 *   é uma transferência entre contas da parceria, e cada lado dela se concilia
 *   no extrato da sua conta — a saída na origem, a entrada no destino.
 *
 * **A regra é a soma, no centavo.** O extrato tem sinal (crédito positivo,
 * débito negativo); do lado do sistema, a receita entra positiva e o pagamento
 * negativo. O grupo só existe se as duas somas forem iguais — em centavos
 * inteiros, porque `0.1 + 0.2` não é `0.3` em ponto flutuante e uma
 * conciliação que "quase fecha" não fecha.
 *
 * **Não há ajuste para fechar a diferença.** Se não bate, não concilia: a
 * diferença é o que a conciliação existe para mostrar, e criar um lançamento
 * para escondê-la seria forjar a conta.
 */

export interface ItemExtrato {
  id: string;
  /** Com sinal: crédito positivo, débito negativo. */
  valor: number;
  conciliado: boolean;
  ignorado: boolean;
}

/**
 * O lado do sistema. A transferência entra por um dos dois lados: `TRANSF_SAIDA`
 * no extrato da conta de origem (débito), `TRANSF_ENTRADA` no de destino.
 */
export type TipoLancamentoGrupo = 'PAGAMENTO' | 'RECEITA' | 'TRANSF_SAIDA' | 'TRANSF_ENTRADA';

/** O que entra na conta soma; o que sai subtrai. */
export const sinalDoTipo = (tipo: TipoLancamentoGrupo): 1 | -1 =>
  tipo === 'RECEITA' || tipo === 'TRANSF_ENTRADA' ? 1 : -1;

export interface ItemLancamento {
  id: string;
  tipo: TipoLancamentoGrupo;
  /** Sempre positivo, como gravado; o tipo dá o sentido. */
  valor: number;
  conciliado: boolean;
}

/** Real com sinal → centavos inteiros. */
export const centavos = (v: number): number => Math.round(v * 100);

/** Soma do extrato, em centavos. */
export function somaExtrato(itens: Pick<ItemExtrato, 'valor'>[]): number {
  return itens.reduce((s, i) => s + centavos(i.valor), 0);
}

/** Soma do sistema, em centavos: entrada (receita, transferência recebida) soma; saída subtrai. */
export function somaLancamentos(itens: Pick<ItemLancamento, 'tipo' | 'valor'>[]): number {
  return itens.reduce((s, i) => s + sinalDoTipo(i.tipo) * centavos(Math.abs(i.valor)), 0);
}

/**
 * O que impede o grupo de existir. Nulo quando pode.
 *
 * A ordem das perguntas é a da tela: primeiro "escolheu os dois lados?", depois
 * "algum já foi usado?", por fim "as somas batem?" — com a diferença na frase,
 * porque "não bate" sem dizer quanto obriga a pessoa a refazer a conta.
 */
export function motivoRecusa(extratos: ItemExtrato[], lancamentos: ItemLancamento[]): string | null {
  if (!extratos.length || !lancamentos.length)
    return 'Escolha ao menos uma linha do extrato e um lançamento do sistema.';

  const idsExtrato = new Set(extratos.map((e) => e.id));
  const idsLanc = new Set(lancamentos.map((l) => `${l.tipo}:${l.id}`));
  if (idsExtrato.size !== extratos.length || idsLanc.size !== lancamentos.length)
    return 'A mesma linha foi escolhida duas vezes.';

  // Os dois lados da mesma transferência no mesmo par somam zero e não provam
  // nada: cada lado se confirma no extrato da sua própria conta.
  const transf = lancamentos.filter((l) => l.tipo === 'TRANSF_SAIDA' || l.tipo === 'TRANSF_ENTRADA').map((l) => l.id);
  if (new Set(transf).size !== transf.length)
    return 'A mesma transferência entrou pelos dois lados. Concilie a saída no extrato da conta de origem e a entrada no da conta de destino.';

  if (extratos.some((e) => e.ignorado))
    return 'Há linha do extrato marcada como ignorada. Desfaça o "Ignorar" antes de conciliá-la.';
  if (extratos.some((e) => e.conciliado))
    return 'Há linha do extrato já conciliada. Desfaça o par anterior antes de usá-la em outro.';
  if (lancamentos.some((l) => l.conciliado))
    return 'Há lançamento do sistema já conciliado. Desfaça o par anterior antes de usá-lo em outro.';

  const diferenca = somaLancamentos(lancamentos) - somaExtrato(extratos);
  if (diferenca !== 0) {
    const reais = (Math.abs(diferenca) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    return `As somas não batem: diferença de ${reais}. A conciliação só fecha com valores iguais no centavo.`;
  }
  return null;
}
