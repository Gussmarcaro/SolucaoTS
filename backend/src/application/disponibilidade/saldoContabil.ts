import type { ContaBancariaChave } from '@/core/conciliacao/contas';

/**
 * O saldo **contábil** de cada conta no último dia do exercício.
 *
 * O manual é expresso: o saldo da disponibilidade é o da **data final do
 * período** da prestação — 31/12 do exercício, não o de hoje. Ele era digitado
 * à mão, e a conta que o produz já está toda no sistema: o que entrou pela
 * conta, menos o que saiu por ela.
 *
 * ## O que esta conta é, e o que ela não é
 *
 * É o **contábil**: a soma dos lançamentos que o órgão registrou. Não é o
 * **bancário**, que vem do extrato — e que o leitor de OFX ainda não captura.
 * Os dois são campos distintos no schema justamente porque podem divergir, e a
 * diferença entre eles é o que a conciliação existe para explicar. Sugerir o
 * mesmo número nos dois apagaria essa diferença e faria o documento afirmar
 * uma conciliação que ninguém fez.
 *
 * ## Por que o ponto de partida é zero
 *
 * A conta de uma parceria nasce para ela e recebe o primeiro repasse zerada —
 * é essa a prática, e é o que torna a conta possível. Numa conta que já tinha
 * saldo antes do convênio o número sai menor que o real, e por isso ele é
 * **sugestão**: aparece ao lado do campo, não dentro dele. Quem assina é quem
 * confere.
 *
 * ## Corrente e aplicação são duas contas
 *
 * O bloco Disponibilidades declara o saldo por banco + agência + conta +
 * **tipo**, e a corrente e a aplicação do Banco do Brasil têm o mesmo número.
 * Somadas, a corrente aparecia com o dinheiro que já estava aplicado. Por isso
 * a chave inclui o tipo, e a **transferência entre contas** (aplicação,
 * resgate) entra como saída numa e entrada na outra — não é receita nem
 * despesa, mas muda o saldo de cada uma.
 *
 * Função pura: o número vai para um documento assinado pelo dirigente.
 */

export interface MovimentoDaConta extends ContaBancariaChave {
  /** 1 = corrente, 2 = investimento. */
  contaTipo: number;
  /** Tudo que entrou na conta até a data final (repasses, rendimentos, outras). */
  entradas: number;
  /** Tudo que saiu (pagamentos). */
  saidas: number;
}

export interface SaldoSugerido extends ContaBancariaChave {
  contaTipo: number;
  entradas: number;
  saidas: number;
  /** `entradas − saidas`, em centavos exatos. */
  saldoContabil: number;
  /** Quantos lançamentos sustentam o número — zero merece desconfiança. */
  lancamentos: number;
}

/** Soma em centavos e volta a reais: evita o centavo perdido do ponto flutuante. */
const centavos = (v: number) => Math.round(v * 100);

/**
 * O tipo de um lançamento que só sabe banco, agência e conta.
 *
 * Pagamento e receita antiga não guardam o tipo. Se o ajuste declara essa
 * conta só como aplicação, é a aplicação; havendo a corrente (ou nenhuma
 * declaração), é a corrente — é de lá que o dinheiro sai e entra.
 */
export function tipoPresumido(chave: string, declaradas: { chave: string; contaTipo: number | null }[]): number {
  const tipos = new Set(declaradas.filter((d) => d.chave === chave).map((d) => d.contaTipo ?? 1));
  return tipos.size === 1 && tipos.has(2) ? 2 : 1;
}

export function saldoContabilDaConta(m: MovimentoDaConta, lancamentos: number): SaldoSugerido {
  return {
    banco: m.banco,
    agencia: m.agencia,
    conta: m.conta,
    contaTipo: m.contaTipo,
    entradas: m.entradas,
    saidas: m.saidas,
    saldoContabil: (centavos(m.entradas) - centavos(m.saidas)) / 100,
    lancamentos,
  };
}
