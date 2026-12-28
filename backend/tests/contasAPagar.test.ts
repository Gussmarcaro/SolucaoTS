import { describe, expect, it } from 'vitest';
import { avaliarConta, contasAPagar, diasEntre, type ContaBruta } from '../src/core/relatorio/contasAPagar';
import { hojeEmSaoPaulo } from '../src/application/relatorio/RelatorioUseCases';

/**
 * Contas a pagar — **sem banco**.
 *
 * Errar aqui não quebra tela nenhuma: a nota paga aparece em aberto, ou a
 * vencida aparece em dia, e alguém paga duas vezes ou paga com multa.
 */

const HOJE = '2026-12-28';

const conta = (over: Partial<ContaBruta>): ContaBruta => ({
  id: 'n1',
  dataVencimento: '2027-01-05',
  valorDevido: 900,
  pagamentos: [],
  ...over,
});

describe('avaliarConta', () => {
  it('a vencer, vence hoje e vencida, pelo dia', () => {
    expect(avaliarConta(conta({ dataVencimento: '2027-01-05' }), HOJE)).toMatchObject({ situacao: 'A_VENCER', dias: 8 });
    expect(avaliarConta(conta({ dataVencimento: HOJE }), HOJE)).toMatchObject({ situacao: 'VENCE_HOJE', dias: 0 });
    expect(avaliarConta(conta({ dataVencimento: '2026-12-20' }), HOJE)).toMatchObject({ situacao: 'VENCIDA', dias: -8 });
  });

  it('paga vence tudo, inclusive o vencimento passado', () => {
    const c = avaliarConta(conta({ dataVencimento: '2026-12-01', pagamentos: [{ data: '2026-12-10', valor: 900 }] }), HOJE);
    expect(c).toMatchObject({ situacao: 'PAGA', saldo: 0, parcial: false, ultimoPagamento: '2026-12-10' });
  });

  it('parcial: pagou parte, continua com a situação do vencimento', () => {
    const c = avaliarConta(conta({ dataVencimento: '2026-12-20', pagamentos: [{ data: '2026-12-15', valor: 400 }] }), HOJE);
    expect(c).toMatchObject({ situacao: 'VENCIDA', pago: 400, saldo: 500, parcial: true });
  });

  it('sem vencimento informado', () => {
    expect(avaliarConta(conta({ dataVencimento: null }), HOJE)).toMatchObject({ situacao: 'SEM_VENCIMENTO', dias: null });
  });

  it('dízima de centavo não deixa a nota em aberto', () => {
    const c = avaliarConta(
      conta({ valorDevido: 100, pagamentos: [{ data: HOJE, valor: 33.33 }, { data: HOJE, valor: 33.33 }, { data: HOJE, valor: 33.34 }] }),
      HOJE,
    );
    expect(c.situacao).toBe('PAGA');
  });

  it('pagou a mais: saldo zero, nunca negativo', () => {
    expect(avaliarConta(conta({ pagamentos: [{ data: HOJE, valor: 1000 }] }), HOJE).saldo).toBe(0);
  });
});

describe('contasAPagar', () => {
  const notas: ContaBruta[] = [
    conta({ id: 'paga', dataVencimento: '2026-12-29', pagamentos: [{ data: HOJE, valor: 900 }] }),
    conta({ id: 'futura', dataVencimento: '2027-01-10', valorDevido: 200 }),
    conta({ id: 'proxima', dataVencimento: '2026-12-30', valorDevido: 300 }),
    conta({ id: 'sem', dataVencimento: null, valorDevido: 50 }),
  ];

  it('abertas: tira a paga, ordena pelo vencimento e manda a sem vencimento para o fim', () => {
    const { contas, totais } = contasAPagar(notas, HOJE, 'ABERTAS');
    expect(contas.map((c) => c.id)).toEqual(['proxima', 'futura', 'sem']);
    expect(totais.saldo).toBe(550);
    expect(totais.quantidade).toMatchObject({ A_VENCER: 2, SEM_VENCIMENTO: 1, PAGA: 0 });
  });

  it('pagas: só a paga', () => {
    expect(contasAPagar(notas, HOJE, 'PAGAS').contas.map((c) => c.id)).toEqual(['paga']);
  });

  it('todas: as quatro, e o total pago soma', () => {
    const { contas, totais } = contasAPagar(notas, HOJE, 'TODAS');
    expect(contas).toHaveLength(4);
    expect(totais.pago).toBe(900);
    expect(totais.devido).toBe(1450);
  });
});

describe('datas', () => {
  it('diasEntre atravessa a virada do ano sem fuso', () => {
    expect(diasEntre('2026-12-28', '2027-01-04')).toBe(7);
    expect(diasEntre('2027-03-01', '2027-02-28')).toBe(-1);
  });

  it('hoje é o dia de São Paulo, não o de UTC', () => {
    // 23h30 em São Paulo de 28/12 já é 29/12 em UTC.
    expect(hojeEmSaoPaulo(new Date('2026-12-29T02:30:00Z'))).toBe('2026-12-28');
  });
});
