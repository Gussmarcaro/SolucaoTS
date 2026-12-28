/**
 * Os atalhos do Contas a Pagar — "o que pago semana que vem?".
 *
 * Calculados no navegador, a partir do dia **local** do usuário: é o dia que
 * ele tem na cabeça quando pergunta "hoje". Tudo em texto `YYYY-MM-DD`, sem
 * `Date` atravessando fuso — `new Date('2026-03-01')` em São Paulo volta 28/02.
 */

export type Atalho =
  | 'VENCIDAS'
  | 'HOJE'
  | 'ESTA_SEMANA'
  | 'PROXIMA_SEMANA'
  | 'ESTE_MES'
  | 'PROXIMO_MES'
  | 'PROXIMOS_30'
  | 'SEM_VENCIMENTO'
  | 'PERSONALIZADO';

export const ATALHOS: { id: Atalho; rotulo: string }[] = [
  { id: 'VENCIDAS', rotulo: 'Vencidas' },
  { id: 'HOJE', rotulo: 'Hoje' },
  { id: 'ESTA_SEMANA', rotulo: 'Esta semana' },
  { id: 'PROXIMA_SEMANA', rotulo: 'Próxima semana' },
  { id: 'ESTE_MES', rotulo: 'Este mês' },
  { id: 'PROXIMO_MES', rotulo: 'Próximo mês' },
  { id: 'PROXIMOS_30', rotulo: 'Próximos 30 dias' },
  { id: 'SEM_VENCIMENTO', rotulo: 'Sem vencimento' },
];

export interface Janela {
  de: string;
  ate: string;
  semVencimento: boolean;
}

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Hoje, no dia local. */
export const hojeLocal = (agora: Date = new Date()) => iso(agora);

/** Lê `YYYY-MM-DD` como data local ao meio-dia — longe de qualquer virada de fuso. */
const ler = (s: string) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), 12);

const somarDias = (s: string, n: number) => {
  const d = ler(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};

/**
 * A janela de cada atalho, a partir de `hoje`.
 *
 * **A semana vai de segunda a domingo**, que é como o financeiro a conta: a
 * "próxima semana" pedida numa quarta é a segunda seguinte até o domingo, e
 * "esta semana" começa hoje — o que venceu na segunda já está em Vencidas.
 */
export function janelaDoAtalho(atalho: Atalho, hoje: string): Janela {
  const d = ler(hoje);
  // getDay: 0 = domingo. Dias até o domingo desta semana.
  const ateDomingo = (7 - d.getDay()) % 7;
  const ano = d.getFullYear();
  const mes = d.getMonth();
  const j = (de: string, ate: string): Janela => ({ de, ate, semVencimento: false });

  switch (atalho) {
    case 'VENCIDAS':
      return j('', somarDias(hoje, -1));
    case 'HOJE':
      return j(hoje, hoje);
    case 'ESTA_SEMANA':
      return j(hoje, somarDias(hoje, ateDomingo));
    case 'PROXIMA_SEMANA':
      return j(somarDias(hoje, ateDomingo + 1), somarDias(hoje, ateDomingo + 7));
    case 'ESTE_MES':
      return j(iso(new Date(ano, mes, 1, 12)), iso(new Date(ano, mes + 1, 0, 12)));
    case 'PROXIMO_MES':
      return j(iso(new Date(ano, mes + 1, 1, 12)), iso(new Date(ano, mes + 2, 0, 12)));
    case 'PROXIMOS_30':
      return j(hoje, somarDias(hoje, 30));
    case 'SEM_VENCIMENTO':
      return { de: '', ate: '', semVencimento: true };
    case 'PERSONALIZADO':
      return j('', '');
  }
}
