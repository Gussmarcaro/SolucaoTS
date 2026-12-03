import { describe, expect, it } from 'vitest';
import {
  contaDaLinha,
  contasCadastroDoAjuste,
  errosDaTransferencia,
  pareceTransferencia,
  sentidoDaTransferencia,
  type ContaDaTransferencia,
} from '../src/core/transferencia/transferencia';
import { tipoPresumido, saldoContabilDaConta } from '../src/application/disponibilidade/saldoContabil';

/* Dados fictícios: corrente e aplicação com o mesmo número, como no BB. */
const corrente: ContaDaTransferencia = { id: 'cc', banco: 1, agencia: '1234', conta: '99999-1', contaTipo: 1, fonteRecursoTipo: 1 };
const aplicacao: ContaDaTransferencia = { id: 'ap', banco: 1, agencia: '1234', conta: '99999-1', contaTipo: 2, fonteRecursoTipo: 1 };
const outraFonte: ContaDaTransferencia = { id: 'fe', banco: 1, agencia: '1234', conta: '88888-2', contaTipo: 1, fonteRecursoTipo: 5 };
const contas = [corrente, aplicacao, outraFonte];

describe('sentido', () => {
  it('corrente → investimento é aplicação; o inverso, resgate', () => {
    expect(sentidoDaTransferencia(1, 2)).toBe('APLICACAO');
    expect(sentidoDaTransferencia(2, 1)).toBe('RESGATE');
    expect(sentidoDaTransferencia(1, 1)).toBe('ENTRE_CONTAS');
    expect(sentidoDaTransferencia(null, 2)).toBe('APLICACAO');
  });
});

describe('errosDaTransferencia', () => {
  const ok = { data: '2026-03-10', valor: 500, origem: corrente, destino: aplicacao };

  it('aplicação válida passa', () => {
    expect(errosDaTransferencia(ok, contas)).toEqual([]);
  });

  it('mesma conta, valor zero e data ausente são recusados', () => {
    expect(errosDaTransferencia({ ...ok, destino: corrente }, contas).join()).toMatch(/mesma/);
    expect(errosDaTransferencia({ ...ok, valor: 0 }, contas).join()).toMatch(/maior que zero/);
    expect(errosDaTransferencia({ ...ok, data: null }, contas).join()).toMatch(/data/);
  });

  it('conta fora da parceria é recusada', () => {
    expect(errosDaTransferencia(ok, [corrente]).join()).toMatch(/não está entre as contas/);
  });

  it('fontes diferentes não se misturam', () => {
    expect(errosDaTransferencia({ ...ok, destino: outraFonte }, contas).join()).toMatch(/fontes de recurso diferentes/);
  });

  it('conta sem fonte (cadastro antigo) não desempata contra', () => {
    expect(errosDaTransferencia({ ...ok, destino: { ...aplicacao, fonteRecursoTipo: null } }, contas)).toEqual([]);
  });
});

describe('pareceTransferencia', () => {
  it('reconhece aplicação e resgate automáticos', () => {
    for (const d of ['BB RENDE FÁCIL', 'BB Rende Facil', 'APLICACAO AUTOMATICA', 'RESGATE AUTOMATICO', 'APLIC CDB', 'RESG POUPANCA'])
      expect(pareceTransferencia(d)).toBe(true);
  });
  it('rendimento é receita, não transferência', () => {
    expect(pareceTransferencia('RENDIMENTO APLICACAO')).toBe(false);
    expect(pareceTransferencia('PIX ENVIADO FULANO')).toBe(false);
  });
});

describe('contaDaLinha', () => {
  const linha = { banco: 1, agencia: null, conta: '99999-1' };
  it('corrente e aplicação com o mesmo número: a corrente desempata', () => {
    expect(contaDaLinha(linha, contas)?.id).toBe('cc');
  });
  it('a conta do filtro vence', () => {
    expect(contaDaLinha(linha, contas, 'ap')?.id).toBe('ap');
  });
  it('conta que não é da parceria devolve nulo', () => {
    expect(contaDaLinha({ banco: 1, agencia: null, conta: '777' }, contas)).toBeNull();
  });
});

describe('contasCadastroDoAjuste', () => {
  it('o tipo declarado separa corrente de aplicação de mesmo número', () => {
    const declaradas = [{ contaBancariaId: null, banco: 1, agencia: 1234, conta: '999991', contaTipo: 2 }];
    expect(contasCadastroDoAjuste(contas, declaradas).map((c) => c.id)).toEqual(['ap']);
  });
  it('o vínculo pelo id vale sozinho', () => {
    const declaradas = [{ contaBancariaId: 'fe', banco: 0, agencia: 0, conta: '0', contaTipo: null }];
    expect(contasCadastroDoAjuste(contas, declaradas).map((c) => c.id)).toEqual(['fe']);
  });
});

describe('saldo contábil por tipo', () => {
  it('pagamento sem tipo cai na corrente; conta declarada só como aplicação, na aplicação', () => {
    expect(tipoPresumido('1/1234/999991', [{ chave: '1/1234/999991', contaTipo: 1 }, { chave: '1/1234/999991', contaTipo: 2 }])).toBe(1);
    expect(tipoPresumido('1/1234/999991', [{ chave: '1/1234/999991', contaTipo: 2 }])).toBe(2);
    expect(tipoPresumido('1/1234/999991', [])).toBe(1);
  });
  it('a aplicação de 5.000 tira da corrente e põe na aplicação', () => {
    const cc = saldoContabilDaConta({ banco: 1, agencia: '1234', conta: '99999-1', contaTipo: 1, entradas: 10000, saidas: 5000 + 1688.07 }, 3);
    const ap = saldoContabilDaConta({ banco: 1, agencia: '1234', conta: '99999-1', contaTipo: 2, entradas: 5000, saidas: 0 }, 1);
    expect(cc.saldoContabil).toBe(3311.93);
    expect(ap.saldoContabil).toBe(5000);
  });
});
