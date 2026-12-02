import { describe, expect, it } from 'vitest';
import { ehFeriado, pascoa, somarDiasUteis } from '../src/shared/diasUteis';

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (x: Date) => x.toISOString().slice(0, 10);

describe('feriados', () => {
  it('Páscoa conferida com o calendário oficial', () => {
    expect(iso(pascoa(2024))).toBe('2024-03-31');
    expect(iso(pascoa(2025))).toBe('2025-04-20');
    expect(iso(pascoa(2026))).toBe('2026-04-05');
    expect(iso(pascoa(2027))).toBe('2027-03-28');
  });

  it('nacionais, Sexta-feira Santa e 9 de julho (SP)', () => {
    for (const f of ['2026-01-01', '2026-04-03', '2026-04-21', '2026-05-01', '2026-07-09', '2026-09-07', '2026-10-12', '2026-11-02', '2026-11-20', '2026-12-25'])
      expect(ehFeriado(d(f)), f).toBe(true);
  });

  it('Carnaval e Corpus Christi ficam de fora (ponto facultativo)', () => {
    expect(ehFeriado(d('2026-02-17'))).toBe(false); // terça de Carnaval
    expect(ehFeriado(d('2026-06-04'))).toBe(false); // Corpus Christi
  });
});

describe('somarDiasUteis', () => {
  it('pula fim de semana', () => {
    expect(iso(somarDiasUteis(d('2026-08-14'), 1))).toBe('2026-08-17');
  });

  it('pula feriado no meio da semana', () => {
    // Quinta 19/11/2026 + 1 dia útil: sexta 20/11 é feriado → segunda 23.
    expect(iso(somarDiasUteis(d('2026-11-19'), 1))).toBe('2026-11-23');
  });

  it('negativa anual de 2025: 15 dias úteis depois de 31/12, sem o 1º de janeiro', () => {
    expect(iso(somarDiasUteis(d('2025-12-31'), 15))).toBe('2026-01-22');
  });
});
