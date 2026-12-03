import { chaveDaConta, mesmaConta, type ContaBancariaChave } from '@/core/conciliacao/contas';

/**
 * Transferência entre contas da mesma parceria.
 *
 * O caso que a criou é o do Banco do Brasil: o "BB Rende Fácil" tira o saldo
 * da conta corrente e põe na aplicação todo fim de dia, e devolve quando entra
 * um débito. No extrato da corrente isso vira dezenas de débitos e créditos que
 * não são pagamento nem receita. Ficavam pendentes na conciliação para sempre,
 * ou eram "ignorados" — o que tirava da tela sem dizer para onde o dinheiro foi.
 *
 * **Não é receita nem despesa**, e por isso não vai ao Tribunal: o dinheiro
 * continua sendo da parceria. Mas muda o saldo de cada conta, e o bloco
 * Disponibilidades declara o saldo por conta **e por tipo** (corrente e
 * investimento separados). Sem a transferência, a corrente aparecia com o
 * dinheiro que já estava aplicado, e a aplicação zerada.
 *
 * **O rendimento não é transferência.** O que a aplicação rende é receita
 * ("aplicações financeiras" no bloco Receitas, que pode até ser negativa), e é
 * lançado como receita. `pareceTransferencia` por isso não reconhece
 * "rendimento".
 */

/** Conta do cadastro, como a transferência precisa dela. */
export interface ContaDaTransferencia extends ContaBancariaChave {
  id: string;
  /** 1 = corrente, 2 = investimento (tabela oficial `conta_tipo`). */
  contaTipo: number | null;
  fonteRecursoTipo: number | null;
}

export type SentidoTransferencia = 'APLICACAO' | 'RESGATE' | 'ENTRE_CONTAS';

export const ROTULO_SENTIDO: Record<SentidoTransferencia, string> = {
  APLICACAO: 'Aplicação',
  RESGATE: 'Resgate',
  ENTRE_CONTAS: 'Entre contas',
};

/**
 * O sentido sai do **tipo das duas contas**, e não é gravado.
 *
 * Corrente → investimento é aplicação; investimento → corrente é resgate; o
 * resto é transferência entre contas. Conta sem tipo é tratada como corrente —
 * é o que ela é em quase todo cadastro antigo.
 */
export function sentidoDaTransferencia(origemTipo: number | null, destinoTipo: number | null): SentidoTransferencia {
  const o = origemTipo ?? 1;
  const d = destinoTipo ?? 1;
  if (o === 1 && d === 2) return 'APLICACAO';
  if (o === 2 && d === 1) return 'RESGATE';
  return 'ENTRE_CONTAS';
}

/**
 * As contas do **cadastro** que o ajuste declara.
 *
 * O vínculo é declarado do lado do ajuste (`AjusteContaBancaria`), por duas
 * chaves — a mesma decisão de `ajustesDaConta`: o id do cadastro, quando
 * existe, e os dígitos da conta, para as declarações anteriores ao cadastro.
 *
 * **O tipo desempata.** Corrente e aplicação do Banco do Brasil têm o mesmo
 * número; é o tipo que as separa. Se o ajuste declarou "99999-1, tipo 2", a
 * conta "99999-1, tipo 1" do cadastro não é a aplicação. Tipo ausente de
 * qualquer lado não desempata contra.
 */
export interface ContaDeclarada extends ContaBancariaChave {
  contaBancariaId: string | null;
  contaTipo: number | null;
}

export function contasCadastroDoAjuste<C extends ContaDaTransferencia>(cadastro: C[], declaradas: ContaDeclarada[]): C[] {
  return cadastro.filter((c) =>
    declaradas.some(
      (d) =>
        d.contaBancariaId === c.id ||
        (!d.contaBancariaId &&
          chaveDaConta(d) === chaveDaConta(c) &&
          (d.contaTipo == null || c.contaTipo == null || d.contaTipo === c.contaTipo)),
    ),
  );
}

export interface DadosTransferencia {
  data: string | null;
  valor: number;
  origem: ContaDaTransferencia | null;
  destino: ContaDaTransferencia | null;
}

/**
 * O que impede a transferência de existir. Lista vazia quando pode.
 *
 * `contasDoAjuste` é o conjunto de contas da parceria: transferir para uma
 * conta que o ajuste não declara é tirar dinheiro da parceria — e isso é
 * despesa ou devolução, não transferência.
 */
export function errosDaTransferencia(t: DadosTransferencia, contasDoAjuste: { id: string }[]): string[] {
  const erros: string[] = [];
  if (!t.data || !/^\d{4}-\d{2}-\d{2}$/.test(t.data)) erros.push('Informe a data da transferência.');
  if (!Number.isFinite(t.valor) || Math.round(t.valor * 100) <= 0) erros.push('O valor da transferência precisa ser maior que zero.');
  if (!t.origem) erros.push('Informe a conta de origem.');
  if (!t.destino) erros.push('Informe a conta de destino.');
  if (!t.origem || !t.destino) return erros;

  if (t.origem.id === t.destino.id) erros.push('A conta de origem e a de destino são a mesma.');

  const ids = new Set(contasDoAjuste.map((c) => c.id));
  for (const [rotulo, c] of [['origem', t.origem], ['destino', t.destino]] as const)
    if (!ids.has(c.id))
      erros.push(
        `A conta de ${rotulo} não está entre as contas declaradas nesta parceria (Ajuste → Fontes de Recursos e Contas). ` +
          'Dinheiro que sai da parceria é despesa ou devolução, não transferência.',
      );

  // Cada fonte tem conta própria, e é isso que prova no extrato que o dinheiro
  // federal não pagou o que era do municipal. Transferir entre fontes mistura
  // as duas. Conta sem fonte (cadastro antigo) não desempata contra.
  const fo = t.origem.fonteRecursoTipo;
  const fd = t.destino.fonteRecursoTipo;
  if (fo != null && fd != null && fo !== fd)
    erros.push('As duas contas são de fontes de recurso diferentes. A transferência só é aceita entre contas da mesma fonte.');

  return erros;
}

/**
 * O histórico do extrato parece aplicação ou resgate automático?
 *
 * Serve só para **destacar** a linha na tela e oferecer o atalho — nada é
 * lançado sozinho. Os nomes vêm dos extratos reais: "BB RENDE FÁCIL",
 * "APLICAÇÃO"/"RESGATE" (e as abreviações "APLIC", "RESG"), "CDB",
 * "POUPANÇA", "INVEST".
 *
 * "Rendimento" fica de fora, de propósito: rendimento é receita.
 */
export function pareceTransferencia(descricao: string): boolean {
  const t = descricao
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase();
  if (/RENDIMENTO|REND\.? ?PAGO|JUROS/.test(t)) return false;
  return /RENDE ?FACIL|APLICACAO|RESGATE|\bAPLIC\b|\bRESG\b|\bCDB\b|POUPANCA|INVEST|TRANSF.*(MESMA TITUL|PROPRIA)/.test(t);
}

/**
 * De qual conta do cadastro é a linha do extrato.
 *
 * O extrato traz banco, agência (às vezes) e conta — não o tipo. Corrente e
 * aplicação do Banco do Brasil têm o mesmo número, então os dígitos sozinhos
 * podem apontar para duas contas. A ordem de desempate:
 *
 * 1. a conta escolhida no filtro da tela, se for uma das candidatas;
 * 2. a única candidata;
 * 3. a única candidata **corrente** — o OFX que se baixa é o da corrente.
 *
 * Sem resposta única, devolve nulo e a tela pede que se escolha a conta.
 */
export function contaDaLinha<C extends ContaDaTransferencia>(
  linha: ContaBancariaChave,
  contas: C[],
  preferidaId?: string,
): C | null {
  const candidatas = contas.filter((c) => mesmaConta(linha, c));
  const preferida = preferidaId ? candidatas.find((c) => c.id === preferidaId) : undefined;
  if (preferida) return preferida;
  if (candidatas.length === 1) return candidatas[0];
  const correntes = candidatas.filter((c) => (c.contaTipo ?? 1) === 1);
  return correntes.length === 1 ? correntes[0] : null;
}
