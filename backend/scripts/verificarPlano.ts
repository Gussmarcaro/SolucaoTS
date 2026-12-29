/**
 * Confere as competências do Plano de Aplicação. Sem banco.
 *
 * O número de meses **multiplica dinheiro**: é ele que transforma o mensal
 * digitado no total do exercício, e o plano é o teto contra o qual a despesa da
 * prestação é conferida. Errá-lo não quebra tela nenhuma — grava um plano maior
 * que o pactuado, e a divergência só aparece quando alguém soma à mão.
 *
 *   npm run verificar:plano
 */
import { janelaDoExercicio } from '../src/core/planoAplicacao/competencias';
import { numerarRubricas } from '../src/core/planoAplicacao/ordemRubricas';
import { explicarFontesSemConta, fontesSemConta } from '../src/core/ajuste/fontesSemConta';
import {
  conferirTotalDoPlano,
  explicarPlano,
  valorGlobalEfetivo,
} from '../src/core/planoAplicacao/totalDoPlano';

const falhas: string[] = [];
const conferir = (descricao: string, ok: boolean, detalhe = '') => {
  console.log(`  ${ok ? 'ok  ' : 'FALHA'} ${descricao}${detalhe ? ` — ${detalhe}` : ''}`);
  if (!ok) falhas.push(descricao);
};

console.log('\nPlano de Aplicação — competências do exercício\n');

// O caso que motivou tudo: convênio assinado no meio do ano.
{
  const em2026 = janelaDoExercicio(2026, '2026-06-01', '2027-05-31');
  const em2027 = janelaDoExercicio(2027, '2026-06-01', '2027-05-31');
  conferir('2026 tem 7 competências (jun–dez)', em2026?.meses === 7, String(em2026?.meses));
  conferir('e começa em junho', em2026?.primeiro === 6 && em2026?.ultimo === 12);
  conferir('2027 tem 5 (jan–mai)', em2027?.meses === 5, String(em2027?.meses));
  conferir('e termina em maio', em2027?.primeiro === 1 && em2027?.ultimo === 5);
  conferir(
    'os dois são marcados como parciais',
    !!em2026?.parcial && !!em2027?.parcial,
    'a tela usa isso para explicar por que o anual não é doze vezes o mensal',
  );
}

// Ano do meio da vigência: cheio.
{
  const j = janelaDoExercicio(2027, '2026-06-01', '2028-05-31');
  conferir('ano no meio da vigência é cheio', j?.meses === 12 && j?.parcial === false);
}

// Vigência dentro de um ano só.
{
  const j = janelaDoExercicio(2026, '2026-03-10', '2026-08-31');
  conferir('vigência curta corta dos dois lados', j?.meses === 6 && j?.primeiro === 3 && j?.ultimo === 8);
}
{
  const j = janelaDoExercicio(2026, '2026-07-05', '2026-07-28');
  conferir('vigência de um mês dá uma competência', j?.meses === 1 && j?.primeiro === 7);
}

// O dia decide a **ponta**, e só ela: não existe meia competência.
{
  const a = janelaDoExercicio(2026, '2026-06-05', '2026-12-20');
  const b = janelaDoExercicio(2026, '2026-06-01', '2026-12-31');
  conferir(
    'o dia não parte a competência pelo meio',
    JSON.stringify(a) === JSON.stringify(b),
    'as duas ocupam jun–dez: a rubrica é mensal, não pro rata',
  );
}
{
  // 30/06 é um dia de junho; 01/12 é um dia de dezembro. Nenhum dos dois
  // comporta um mês de rubrica, e cobrá-lo inflaria o plano em dois meses.
  const j = janelaDoExercicio(2026, '2026-06-30', '2026-12-01');
  conferir(
    'ponta de um dia não vira competência',
    j?.primeiro === 7 && j?.ultimo === 11 && j?.meses === 5,
    JSON.stringify(j),
  );
}

/*
 * O caso real que originou a regra.
 *
 * Convênio de 29/01/2026 a 28/01/2027: doze meses de vigência encostando em
 * treze meses do calendário. Contando mês a mês dava 12 + 1 = **13**
 * competências, e o valor mensal × 13 estourava o valor global do ajuste.
 */
{
  const a = janelaDoExercicio(2026, '2026-01-29', '2027-01-28');
  const b = janelaDoExercicio(2027, '2026-01-29', '2027-01-28');
  conferir(
    'janeiro de três dias não vira competência',
    a?.primeiro === 2 && a?.ultimo === 12 && a?.meses === 11,
    JSON.stringify(a),
  );
  conferir(
    'janeiro de 28 dias vira, e é a última competência',
    b?.primeiro === 1 && b?.ultimo === 1 && b?.meses === 1,
    JSON.stringify(b),
  );
  conferir(
    'as duas pontas somam doze competências, não treze',
    (a?.meses ?? 0) + (b?.meses ?? 0) === 12,
  );
}

// O empate: as pontas se completam, e exatamente uma delas fica.
{
  // Abril tem 30 dias; 16..30 são 15 e 1..15 são 15. Sem desempate seriam 11
  // ou 13 competências — nunca as doze que o convênio dura.
  const a = janelaDoExercicio(2026, '2026-04-16', '2027-04-15');
  const b = janelaDoExercicio(2027, '2026-04-16', '2027-04-15');
  conferir(
    'mês partido ao meio desempata para dentro no início',
    a?.primeiro === 4 && a?.ultimo === 12 && a?.meses === 9,
    JSON.stringify(a),
  );
  conferir(
    'e para fora no fim, somando doze',
    b?.meses === 3 && (a?.meses ?? 0) + (b?.meses ?? 0) === 12,
    JSON.stringify(b),
  );
}

// Vigência invertida: o ano cheio, como antes da regra — é cadastro pela
// metade, não janela menor.
{
  const j = janelaDoExercicio(2026, '2026-12-31', '2026-01-01');
  conferir('vigência invertida não inventa janela', j?.meses === 12 && j?.parcial === false);
}

// Sem vigência, o ano é cheio — a regra nova não tranca o cadastro antigo.
{
  conferir('sem início, ano cheio', janelaDoExercicio(2026, null, '2027-05-31')?.meses === 12);
  conferir('sem fim, ano cheio', janelaDoExercicio(2026, '2026-06-01', null)?.meses === 12);
  conferir('sem nenhuma das duas, ano cheio', janelaDoExercicio(2026, null, null)?.meses === 12);
  conferir(
    'data fora do formato ISO também cai no ano cheio',
    janelaDoExercicio(2026, '01/06/2026', '31/05/2027')?.meses === 12,
    'recusar aqui trancaria quem hoje consegue salvar',
  );
}

// Fora da vigência: nulo, não janela vazia.
{
  conferir(
    'exercício anterior à vigência é recusado',
    janelaDoExercicio(2025, '2026-06-01', '2027-05-31') === null,
  );
  conferir(
    'exercício posterior também',
    janelaDoExercicio(2028, '2026-06-01', '2027-05-31') === null,
    'não é um plano menor: é um plano de um ano em que a parceria não vigora',
  );
}

// O ano civil cheio não é "parcial" só por ter 12 meses contados.
{
  const j = janelaDoExercicio(2026, '2026-01-01', '2026-12-31');
  conferir('ano civil exato não é parcial', j?.meses === 12 && j?.parcial === false);
}


// ------------------------------------------- a ordem digitada é preservada
{
  /*
   * O plano é gravado uma linha por rubrica **e mês**, e a leitura ordenava
   * por categoria — alfabético. O quadro digitado na ordem do plano de
   * trabalho voltava reorganizado da primeira leitura depois de salvar.
   */
  const itens = [
    { categoria: 'Recursos Humanos', subcategoria: 'Salários', mes: 1 },
    { categoria: 'Recursos Humanos', subcategoria: 'Salários', mes: 2 },
    { categoria: 'Recursos Humanos', subcategoria: 'Encargos', mes: 1 },
    { categoria: 'Combustível', subcategoria: 'Combustível', mes: 1 },
  ];
  const n = numerarRubricas(itens);

  conferir('a primeira rubrica recebe 1', n[0].ordem === 1);
  conferir(
    'os doze meses de uma rubrica compartilham o número',
    n[0].ordem === n[1].ordem,
    'numerar linha a linha espalharia os meses da mesma categoria pelo quadro',
  );
  conferir('a segunda rubrica recebe 2', n[2].ordem === 2, 'mesma categoria, outra subcategoria');
  conferir(
    'Combustível fica em 3, não em 1',
    n[3].ordem === 3,
    'é onde o usuário o digitou; alfabeticamente viria primeiro',
  );
  conferir(
    'zero não é usado',
    n.every((i) => i.ordem > 0),
    'o 0 é das linhas anteriores à coluna, que caem no desempate alfabético',
  );
}

// Rubrica sem nome: o cronograma a aceita, porque nasceu agregado.
{
  const n = numerarRubricas([
    { categoria: null, subcategoria: null, mes: 1 },
    { categoria: null, subcategoria: null, mes: 2 },
    { categoria: 'Obras', subcategoria: 'Obras', mes: 1 },
  ]);
  conferir('rubrica vazia forma um grupo só', n[0].ordem === 1 && n[1].ordem === 1);
  conferir('e não colide com a seguinte', n[2].ordem === 2);
}


// ---------------- o total do plano tem de coincidir com o do ajuste
{
  /*
   * O erro que esta conta existe para pegar: o plano é digitado MENSAL e somado
   * ANUAL, e confundir as colunas multiplica o plano pelo número de
   * competências sem nada parecer errado. Um ajuste de R$ 1,5 mi recebeu um
   * plano de R$ 12 mi — os dois números são plausíveis olhando para a tela.
   */
  const c = conferirTotalDoPlano(12_000_000, 1_500_000);
  conferir('plano oito vezes maior é acusado', c.situacao === 'A_MAIOR');
  conferir('e a diferença é o excesso', c.diferenca === 10_500_000);
  conferir('a frase diz os dois números', explicarPlano(c).includes('12.000.000') && explicarPlano(c).includes('1.500.000'));

  conferir('plano igual confere', conferirTotalDoPlano(1_500_000, 1_500_000).confere);
  // O caso real: R$ 23.202.380,52 contra 23.202.380,49 — o mensal com centavos
  // não multiplica exato, e não há como acertar pela tela.
  const arred = conferirTotalDoPlano(23_202_380.52, 23_202_380.49);
  conferir('três centavos de arredondamento conferem', arred.confere);
  conferir('e a frase diz que é arredondamento', explicarPlano(arred).includes('arredondamento'));
  conferir('um real ainda confere', conferirTotalDoPlano(1_500_001, 1_500_000).confere);
  conferir('um real e um centavo reprova', !conferirTotalDoPlano(1_500_001.01, 1_500_000).confere);
  conferir('para menos também', !conferirTotalDoPlano(1_499_998.99, 1_500_000).confere);

  conferir(
    'plano vazio é SEM_PLANO, não A_MENOR',
    conferirTotalDoPlano(0, 1_500_000).situacao === 'SEM_PLANO',
    'quem não cadastrou precisa ouvir outra coisa de quem cadastrou de menos',
  );
  conferir(
    'plano menor diz quanto falta',
    explicarPlano(conferirTotalDoPlano(1_000_000, 1_500_000)).includes('faltam'),
  );
}

// O aditivo muda o valor a comparar — e é o caso em que o plano DEVE mudar.
{
  conferir(
    'sem aditivo, o valor é o global',
    valorGlobalEfetivo(1_500_000, []) === 1_500_000,
  );
  conferir(
    'acréscimo entra na base',
    valorGlobalEfetivo(1_500_000, [{ valorAcrescido: 300_000, valorSuprimido: null }]) === 1_800_000,
    'comparar contra o global cru acusaria de errado justamente o ajuste aditivado',
  );
  conferir(
    'supressão sai da base',
    valorGlobalEfetivo(1_500_000, [{ valorAcrescido: null, valorSuprimido: 200_000 }]) === 1_300_000,
  );
  conferir(
    'vários aditivos se acumulam',
    valorGlobalEfetivo(1_000_000, [
      { valorAcrescido: 500_000, valorSuprimido: null },
      { valorAcrescido: null, valorSuprimido: 100_000 },
      { valorAcrescido: 50_000, valorSuprimido: 50_000 },
    ]) === 1_400_000,
  );
}



// ------------------ toda fonte de recurso precisa de conta bancária
{
  /*
   * O sistema já checava o sentido contrário — toda conta declara uma fonte
   * prevista. Faltava este: dava para declarar as fontes 1, 2 e 5 e cadastrar
   * conta só para a 1, e o ajuste passava inteiro, com duas fontes sem onde
   * receber. Encontrado em dado real: um ajuste com três fontes e quatro
   * contas, **todas sem fonte**.
   */
  conferir(
    'fonte sem conta é apontada',
    fontesSemConta([1, 2, 5], [{ fonteRecursoTipo: 1 }]).join(',') === '2,5',
  );
  conferir(
    'todas cobertas não apontam nada',
    fontesSemConta([1, 2], [{ fonteRecursoTipo: 2 }, { fonteRecursoTipo: 1 }]).length === 0,
    'a ordem das contas não importa',
  );
  conferir(
    'conta SEM fonte não cobre fonte nenhuma',
    fontesSemConta([1, 2], [{ fonteRecursoTipo: null }, { fonteRecursoTipo: null }]).join(',') === '1,2',
    'é exatamente o caso achado em produção — tratá-la como cobertura esconderia o furo',
  );
  conferir(
    'fonte repetida não vira duas pendências',
    fontesSemConta([3, 3], []).join(',') === '3',
  );
  conferir(
    'ajuste sem conta nenhuma aponta todas',
    fontesSemConta([1, 2, 5], []).join(',') === '1,2,5',
  );
  conferir(
    'a frase concorda em número',
    explicarFontesSemConta([2]).includes('A fonte de recurso 2 não tem') &&
      explicarFontesSemConta([2, 5]).includes('As fontes de recurso 2, 5 não têm'),
    'plural errado numa mensagem de bloqueio faz o aviso parecer defeito',
  );
  conferir('sem pendência, sem frase', explicarFontesSemConta([]) === '');
}

console.log(
  falhas.length
    ? `\n${falhas.length} falha(s):\n${falhas.map((f) => `  - ${f}`).join('\n')}\n`
    : '\nTudo certo.\n',
);
process.exit(falhas.length ? 1 : 0);
