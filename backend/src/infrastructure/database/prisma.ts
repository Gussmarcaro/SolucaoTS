import { PrismaClient } from '@prisma/client';
import { definirClienteAuditoria, extensaoAuditoria } from './extensaoAuditoria';
import { extensaoTenant } from './extensaoTenant';
import { definirClientePeriodo, extensaoPeriodoFechado } from './extensaoPeriodoFechado';

/**
 * Instância única do Prisma Client compartilhada pela aplicação.
 *
 * Três extensions, nesta ordem:
 * - **auditoria** preenche `criadoPor` e o órgão na criação, e grava a trilha
 *   de alterações e exclusões, lendo o contexto da requisição;
 * - **período fechado** recusa gravar despesa, pagamento, receita e
 *   transferência com data num período de prestação já fechado;
 * - **tenant** injeta o filtro por órgão em toda consulta às raízes.
 */
const base = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

// A extension usa o client **sem** extensions para ler o estado anterior e
// gravar a trilha; sem isso a própria gravação passaria pela extension.
definirClienteAuditoria(base);
definirClientePeriodo(base);

/*
 * A ordem importa. `$extends` empilha: a última aplicada é a mais externa, ou
 * seja, a primeira a ver a chamada. O tenant precisa vir por último para
 * filtrar **antes** de a auditoria ler o estado anterior do registro — do
 * contrário a trilha leria uma linha que a requisição não podia enxergar.
 */
export const prisma = base.$extends(extensaoAuditoria).$extends(extensaoPeriodoFechado).$extends(extensaoTenant);

/**
 * Cliente **sem** o filtro por órgão — auditado, mas global.
 *
 * Existe para uma única finalidade: as operações da equipe do fornecedor que
 * por definição acontecem fora de um órgão (listar os órgãos para atender,
 * provisionar um cliente novo). Um órgão não pode ser criado de dentro de
 * outro, e o primeiro usuário dele não pode herdar o órgão de quem o cadastra.
 *
 * **Não use em mais nada.** Todo import deste símbolo fora de
 * `PrismaSuporteRepository` é um furo no isolamento — `verificar:tenant`
 * reprova. A autorização de quem chega aqui é a marca `Usuario.suporte`,
 * conferida em `SuporteUseCases`.
 */
export const prismaGlobal = base.$extends(extensaoAuditoria).$extends(extensaoPeriodoFechado);
