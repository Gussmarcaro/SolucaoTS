import { describe, expect, it } from 'vitest';
import { fechadoQueContem, sugerirProximo, validarPeriodo } from '../src/core/periodoPrestacao/periodo';
import { camposDeConteudo, dataIso } from '../src/core/periodoPrestacao/trava';
import { exerciciosDaExecucao, janelaDoExercicio, vigenciaDoPlano } from '../src/core/planoAplicacao/competencias';

/**
 * Períodos de prestação ao concedente, a trava do fechado e as competências
 * fixadas do plano — **sem banco**. Os números são os do caso real: vigência de
 * 12/12/2026 a 11/12/2027, primeiro período de 14/12 a 31/12/2026, plano de
 * jan a dez/2027.
 */

describe('validarPeriodo', () => {
  it('aceita o primeiro período parcial e o mês cheio', () => {
    expect(() => validarPeriodo({ inicio: '2026-12-14', fim: '2026-12-31' }, [])).not.toThrow();
    expect(() =>
      validarPeriodo({ inicio: '2027-01-01', fim: '2027-01-31' }, [{ id: 'a', inicio: '2026-12-14', fim: '2026-12-31' }]),
    ).not.toThrow();
  });

  it('recusa sobreposição, fim antes do início e data fora do formato', () => {
    const outros = [{ id: 'a', inicio: '2026-12-14', fim: '2026-12-31' }];
    expect(() => validarPeriodo({ inicio: '2026-12-31', fim: '2027-01-31' }, outros)).toThrow(/sobrepõe/);
    expect(() => validarPeriodo({ inicio: '2027-01-31', fim: '2027-01-01' }, [])).toThrow(/anterior/);
    expect(() => validarPeriodo({ inicio: '31/01/2027', fim: '2027-01-31' }, [])).toThrow(/AAAA-MM-DD/);
  });

  it('a edição não se compara consigo mesma', () => {
    const outros = [{ id: 'a', inicio: '2026-12-14', fim: '2026-12-31' }];
    expect(() => validarPeriodo({ id: 'a', inicio: '2026-12-12', fim: '2026-12-31' }, outros)).not.toThrow();
  });
});

describe('sugerirProximo', () => {
  it('o primeiro começa na vigência e vai ao fim do mês', () => {
    expect(sugerirProximo([], '2026-12-12', '2026-12-29')).toEqual({ inicio: '2026-12-12', fim: '2026-12-31' });
  });
  it('depois, o mês seguinte inteiro — inclusive fevereiro', () => {
    expect(sugerirProximo([{ fim: '2026-12-31' }], '2026-12-12', '2027-01-05')).toEqual({ inicio: '2027-01-01', fim: '2027-01-31' });
    expect(sugerirProximo([{ fim: '2027-01-31' }, { fim: '2026-12-31' }], null, '2027-02-05')).toEqual({
      inicio: '2027-02-01',
      fim: '2027-02-28',
    });
  });
});

describe('fechadoQueContem', () => {
  const ps = [
    { inicio: '2026-12-14', fim: '2026-12-31', situacao: 'FECHADO' as const },
    { inicio: '2027-01-01', fim: '2027-01-31', situacao: 'ABERTO' as const },
  ];
  it('só o fechado trava, e as pontas são inclusivas', () => {
    expect(fechadoQueContem(ps, '2026-12-14')).toBe(ps[0]);
    expect(fechadoQueContem(ps, '2026-12-31')).toBe(ps[0]);
    expect(fechadoQueContem(ps, '2027-01-10')).toBeNull();
    expect(fechadoQueContem(ps, '2026-12-13')).toBeNull();
  });
});

describe('camposDeConteudo — o que a trava considera alteração', () => {
  it('apropriar e conciliar não são conteúdo', () => {
    expect(camposDeConteudo('Pagamento', { prestacaoId: 'p1' })).toEqual([]);
    expect(camposDeConteudo('Pagamento', { conciliacaoGrupoId: 'g1' })).toEqual([]);
    expect(camposDeConteudo('TransferenciaConta', { grupoOrigemId: null })).toEqual([]);
  });
  it('regravar o mesmo ajuste não conta; mudar valor ou data conta', () => {
    const antes = { ajusteId: 'a1', valor: '100.00', dataPagamento: new Date('2026-12-20') };
    expect(camposDeConteudo('Pagamento', { prestacaoId: 'p1', ajusteId: 'a1' }, antes)).toEqual([]);
    expect(camposDeConteudo('Pagamento', { valor: 150 }, antes)).toEqual(['valor']);
    expect(camposDeConteudo('Pagamento', { dataPagamento: new Date('2026-12-20') }, antes)).toEqual([]);
    expect(camposDeConteudo('Pagamento', { dataPagamento: new Date('2027-01-02') }, antes)).toEqual(['dataPagamento']);
  });
  it('campo novo nasce travado, e escrita aninhada é conteúdo', () => {
    expect(camposDeConteudo('DocumentoFiscal', { campoQueNaoExisteAinda: 1 })).toEqual(['campoQueNaoExisteAinda']);
    expect(camposDeConteudo('DocumentoFiscal', { retencoes: { deleteMany: {} } }, { retencoes: [] })).toEqual(['retencoes']);
  });
  it('lê a data em Date, texto ou { set }', () => {
    expect(dataIso(new Date('2026-12-20T00:00:00Z'))).toBe('2026-12-20');
    expect(dataIso('2026-12-20')).toBe('2026-12-20');
    expect(dataIso({ set: '2026-12-20' })).toBe('2026-12-20');
    expect(dataIso(null)).toBeNull();
  });
});

describe('competências do plano fixadas pelo concedente', () => {
  const ajuste = {
    vigenciaInicial: '2026-12-12',
    vigenciaFinal: '2027-12-11',
    competenciaInicial: '2027-01',
    competenciaFinal: '2027-12',
  };

  it('sem competências, segue a vigência: dez/26 a nov/27', () => {
    const v = vigenciaDoPlano({ ...ajuste, competenciaInicial: null, competenciaFinal: null });
    expect(janelaDoExercicio(2026, v.inicial, v.final)).toMatchObject({ primeiro: 12, ultimo: 12, meses: 1 });
    expect(janelaDoExercicio(2027, v.inicial, v.final)).toMatchObject({ primeiro: 1, ultimo: 11, meses: 11 });
  });

  it('com jan–dez/2027: doze competências em 2027 e nenhuma em 2026', () => {
    const v = vigenciaDoPlano(ajuste);
    expect(v).toEqual({ inicial: '2027-01-01', final: '2027-12-31' });
    expect(janelaDoExercicio(2027, v.inicial, v.final)).toMatchObject({ primeiro: 1, ultimo: 12, meses: 12, parcial: false });
    expect(janelaDoExercicio(2026, v.inicial, v.final)).toBeNull();
  });

  it('a despesa de dez/2026 conta no plano de 2027', () => {
    expect(exerciciosDaExecucao(2027, ajuste)).toEqual([2026, 2027]);
    expect(exerciciosDaExecucao(2027, { ...ajuste, competenciaInicial: null, competenciaFinal: null })).toEqual([2027]);
  });
});
