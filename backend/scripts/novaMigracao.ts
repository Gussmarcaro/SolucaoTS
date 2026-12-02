/**
 * Registra uma mudança do banco no histórico (prisma/migrations).
 *
 *   npm run db:nova-migracao -- nome_curto
 *
 * Compara o `schema.prisma` com `schema-aplicado.prisma` — a foto do schema
 * da última migração — e grava o SQL da diferença numa pasta nova. Não usa
 * banco nenhum: a comparação é entre os dois arquivos.
 *
 * **Leia o SQL antes do commit.** O Prisma não sabe o que é renomear: para
 * ele, trocar o nome de um campo é apagar a coluna e criar outra vazia — e o
 * dado vai embora junto. Quando o script avisar de DROP, e a intenção for
 * renomear, troque o par DROP/ADD por `ALTER TABLE … RENAME COLUMN …`.
 *
 * Em produção, quem aplica é `npm run db:migrar` (prisma migrate deploy).
 */
import { execSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const nome = (process.argv[2] ?? '').trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_|_$/g, '');
if (!nome) {
  console.error('Informe um nome: npm run db:nova-migracao -- nome_curto');
  process.exit(1);
}

// Comando fixo, sem nada vindo da entrada: o nome só entra no nome da pasta.
const sql = execSync(
  'npx prisma migrate diff --from-schema-datamodel prisma/schema-aplicado.prisma --to-schema-datamodel prisma/schema.prisma --script',
  { encoding: 'utf8' },
);

if (/This is an empty migration/.test(sql) || !sql.trim()) {
  console.log('Nada a registrar: o schema é igual ao da última migração.');
  process.exit(0);
}

const carimbo = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
const pasta = join('prisma', 'migrations', `${carimbo}_${nome}`);
mkdirSync(pasta, { recursive: true });
writeFileSync(join(pasta, 'migration.sql'), sql);
copyFileSync('prisma/schema.prisma', 'prisma/schema-aplicado.prisma');
console.log(`Gravado: ${pasta}/migration.sql`);

const perigos = sql.split('\n').filter((l) => /\bDROP (COLUMN|TABLE)\b|ALTER COLUMN .* (TYPE|SET NOT NULL)/i.test(l));
if (perigos.length) {
  console.log('\nATENÇÃO — estas linhas podem apagar ou recusar dados existentes:');
  for (const l of perigos) console.log('  ' + l.trim());
  console.log('Se for renomeação, troque por ALTER TABLE ... RENAME COLUMN ... antes do commit.');
}
