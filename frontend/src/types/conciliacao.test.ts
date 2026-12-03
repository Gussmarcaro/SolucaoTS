import { describe, expect, it } from 'vitest';
import { somaExtrato, somaLancamentos } from './conciliacao';

// Os mesmos números de backend/tests/conciliacaoGrupo.test.ts.
describe('soma do painel de conciliação', () => {
  it('extrato com sinal; sistema com receita positiva e pagamento negativo', () => {
    expect(somaExtrato([{ valor: 30000 }, { valor: -1688.07 }])).toBe(2831193);
    expect(somaLancamentos([{ tipo: 'RECEITA', valor: 30000 }, { tipo: 'PAGAMENTO', valor: 1688.07 }])).toBe(2831193);
  });

  it('a folha paga em vários PIX fecha com o pagamento único', () => {
    const pix = somaExtrato([{ valor: -800 }, { valor: -600.5 }, { valor: -287.57 }]);
    expect(pix).toBe(somaLancamentos([{ tipo: 'PAGAMENTO', valor: 1688.07 }]));
  });

  it('ponto flutuante não abre diferença', () => {
    expect(somaExtrato([{ valor: 0.1 }, { valor: 0.2 }])).toBe(30);
  });

  it('débito contra receita do mesmo valor não fecha', () => {
    expect(somaExtrato([{ valor: -500 }])).not.toBe(somaLancamentos([{ tipo: 'RECEITA', valor: 500 }]));
  });
});

describe('transferência entre contas no painel de soma', () => {
  it('a saída subtrai e a entrada soma, como no servidor', () => {
    expect(somaLancamentos([{ tipo: 'TRANSF_SAIDA', valor: 5000 }])).toBe(somaExtrato([{ valor: -5000 }]));
    expect(somaLancamentos([{ tipo: 'TRANSF_ENTRADA', valor: 1200.5 }])).toBe(somaExtrato([{ valor: 1200.5 }]));
    expect(somaLancamentos([{ tipo: 'TRANSF_ENTRADA', valor: 100 }, { tipo: 'TRANSF_SAIDA', valor: 30 }])).toBe(7000);
  });
});
