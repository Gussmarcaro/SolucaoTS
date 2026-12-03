import { describe, expect, it } from 'vitest';
import { motivoRecusa, somaExtrato, somaLancamentos, type ItemExtrato, type ItemLancamento } from '../src/core/conciliacao/grupo';

const ex = (id: string, valor: number, extra: Partial<ItemExtrato> = {}): ItemExtrato => ({
  id,
  valor,
  conciliado: false,
  ignorado: false,
  ...extra,
});
const pag = (id: string, valor: number, extra: Partial<ItemLancamento> = {}): ItemLancamento => ({
  id,
  tipo: 'PAGAMENTO',
  valor,
  conciliado: false,
  ...extra,
});
const rec = (id: string, valor: number): ItemLancamento => ({ id, tipo: 'RECEITA', valor, conciliado: false });

describe('somas do grupo', () => {
  it('extrato com sinal; sistema com receita positiva e pagamento negativo', () => {
    expect(somaExtrato([ex('a', 30000), ex('b', -1688.07)])).toBe(2831193);
    expect(somaLancamentos([rec('r', 30000), pag('p', 1688.07)])).toBe(2831193);
  });

  it('soma em centavos não sofre com ponto flutuante', () => {
    expect(somaExtrato([ex('a', 0.1), ex('b', 0.2)])).toBe(30);
  });
});

describe('motivoRecusa', () => {
  it('1:1 que bate passa', () => {
    expect(motivoRecusa([ex('e', -1688.07)], [pag('p', 1688.07)])).toBeNull();
  });

  it('uma TED pagando duas notas (1 × 2)', () => {
    expect(motivoRecusa([ex('e', -18740)], [pag('p1', 9370), pag('p2', 9370)])).toBeNull();
  });

  it('a folha paga em vários PIX (n × 1)', () => {
    const pix = [ex('a', -800), ex('b', -600.5), ex('c', -287.57)];
    expect(motivoRecusa(pix, [pag('folha', 1688.07)])).toBeNull();
  });

  it('crédito único contra três receitas (1 × 3)', () => {
    expect(motivoRecusa([ex('e', 45320.18)], [rec('a', 15100), rec('b', 12240.18), rec('c', 17980)])).toBeNull();
  });

  it('diferença de um centavo recusa, e diz quanto', () => {
    const m = motivoRecusa([ex('e', -100)], [pag('p', 100.01)]);
    expect(m).toMatch(/diferença de R\$\s?0,01/);
  });

  it('débito contra receita do mesmo valor não fecha: o sentido conta', () => {
    expect(motivoRecusa([ex('e', -500)], [rec('r', 500)])).toMatch(/não batem/);
  });

  it('exige os dois lados', () => {
    expect(motivoRecusa([], [pag('p', 1)])).toMatch(/ao menos uma/);
    expect(motivoRecusa([ex('e', -1)], [])).toMatch(/ao menos uma/);
  });

  it('não reaproveita o que já foi conciliado ou ignorado', () => {
    expect(motivoRecusa([ex('e', -1, { conciliado: true })], [pag('p', 1)])).toMatch(/extrato já conciliada/);
    expect(motivoRecusa([ex('e', -1, { ignorado: true })], [pag('p', 1)])).toMatch(/ignorada/);
    expect(motivoRecusa([ex('e', -1)], [pag('p', 1, { conciliado: true })])).toMatch(/sistema já conciliado/);
  });

  it('não aceita a mesma linha duas vezes', () => {
    expect(motivoRecusa([ex('e', -1), ex('e', -1)], [pag('p', 2)])).toMatch(/duas vezes/);
  });
});
