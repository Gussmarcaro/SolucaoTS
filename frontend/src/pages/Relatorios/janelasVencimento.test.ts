import { describe, expect, it } from 'vitest';
import { janelaDoAtalho } from './janelasVencimento';

// 30/12/2026 é uma quarta-feira.
const QUARTA = '2026-12-30';

describe('janelaDoAtalho', () => {
  it('vencidas: tudo até ontem', () => {
    expect(janelaDoAtalho('VENCIDAS', QUARTA)).toEqual({ de: '', ate: '2026-12-29', semVencimento: false });
  });

  it('esta semana: de hoje até domingo, atravessando o ano', () => {
    expect(janelaDoAtalho('ESTA_SEMANA', QUARTA)).toMatchObject({ de: QUARTA, ate: '2027-01-03' });
  });

  it('próxima semana: de segunda a domingo seguintes', () => {
    expect(janelaDoAtalho('PROXIMA_SEMANA', QUARTA)).toMatchObject({ de: '2027-01-04', ate: '2027-01-10' });
  });

  it('no domingo, "esta semana" é só hoje e a próxima começa amanhã', () => {
    expect(janelaDoAtalho('ESTA_SEMANA', '2027-01-03')).toMatchObject({ de: '2027-01-03', ate: '2027-01-03' });
    expect(janelaDoAtalho('PROXIMA_SEMANA', '2027-01-03')).toMatchObject({ de: '2027-01-04', ate: '2027-01-10' });
  });

  it('este mês e o próximo, com o último dia certo (fevereiro)', () => {
    expect(janelaDoAtalho('ESTE_MES', QUARTA)).toMatchObject({ de: '2026-12-01', ate: '2026-12-31' });
    expect(janelaDoAtalho('PROXIMO_MES', '2027-01-15')).toMatchObject({ de: '2027-02-01', ate: '2027-02-28' });
  });

  it('próximos 30 dias', () => {
    expect(janelaDoAtalho('PROXIMOS_30', QUARTA)).toMatchObject({ de: QUARTA, ate: '2027-01-29' });
  });

  it('sem vencimento não tem janela', () => {
    expect(janelaDoAtalho('SEM_VENCIMENTO', QUARTA)).toEqual({ de: '', ate: '', semVencimento: true });
  });
});
