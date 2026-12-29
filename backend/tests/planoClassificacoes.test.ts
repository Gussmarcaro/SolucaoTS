import { describe, expect, it } from 'vitest';
import { PlanoAplicacaoUseCases } from '../src/application/planoAplicacao/PlanoAplicacaoUseCases';
import type { IPlanoAplicacaoRepository } from '../src/application/planoAplicacao/IPlanoAplicacaoRepository';
import type { IAjusteRepository } from '../src/application/ajuste/IAjusteRepository';
import type { DadosPlanoItem } from '../src/application/planoAplicacao/dtos';
import { CATEGORIA_DESPESA_CODIGOS } from '../src/core/dominio/tabelasFaseV';

/**
 * Uma subcategoria com mais de uma Categoria de Despesa AUDESP — **sem banco**.
 *
 * O item 1.2 "Benefícios" do plano de trabalho é vale-alimentação e
 * vale-transporte, e o AUDESP os recebe em duas linhas com o mesmo código.
 */

const [CAT_A, CAT_B] = [...CATEGORIA_DESPESA_CODIGOS].slice(0, 2);

function montar() {
  let gravado: DadosPlanoItem[] = [];
  const repo = {
    substituirAno: async (_id: string, _ano: number, itens: DadosPlanoItem[]) => {
      gravado = itens;
      return [];
    },
  } as unknown as IPlanoAplicacaoRepository;
  const ajustes = {
    buscarPorId: async () => ({ vigenciaInicial: '2026-12-12', vigenciaFinal: '2027-12-11' }),
  } as unknown as IAjusteRepository;
  return { uc: new PlanoAplicacaoUseCases(repo, ajustes), gravado: () => gravado };
}

const linha = (categoriaDespesaTipo: number, valorMensal: number) => ({
  categoria: 'Recursos Humanos',
  subcategoria: 'Benefícios',
  categoriaDespesaTipo,
  valorMensal,
});

describe('plano digitado com duas classificações na mesma subcategoria', () => {
  it('grava as duas, cada uma com o seu valor', async () => {
    const { uc, gravado } = montar();
    await uc.salvarDigitado('a1', { ano: 2027, itens: [linha(CAT_A, 72000), linha(CAT_B, 17120)] } as never);
    const g = gravado();
    // vigência 12/12/2026 a 11/12/2027 → 2027 tem 11 competências (jan–nov)
    expect(g.filter((i) => i.categoriaDespesaTipo === CAT_A)).toHaveLength(11);
    expect(g.filter((i) => i.categoriaDespesaTipo === CAT_B)).toHaveLength(11);
    expect(g.find((i) => i.categoriaDespesaTipo === CAT_B)?.valor).toBe(17120);
    expect(new Set(g.map((i) => i.subcategoria))).toEqual(new Set(['Benefícios']));
  });

  it('recusa a mesma classificação duas vezes na mesma subcategoria', async () => {
    const { uc } = montar();
    await expect(
      uc.salvarDigitado('a1', { ano: 2027, itens: [linha(CAT_A, 72000), linha(CAT_A, 17120)] } as never),
    ).rejects.toThrow(/mesma Categoria de Despesa AUDESP/);
  });
});
