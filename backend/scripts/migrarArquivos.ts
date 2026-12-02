/**
 * Leva para o R2 os arquivos que ainda moram no banco.
 *
 *   npm run migrar:arquivos            → copia e confere (não apaga nada do banco)
 *   npm run migrar:arquivos -- --seco  → só conta o que falta
 *   npm run migrar:arquivos -- --limpar → apaga do banco o que JÁ está no R2
 *
 * **Copiar** (sem flag), para cada arquivo com bytes e sem chave:
 *   1. envia ao R2;
 *   2. baixa de volta e compara o sha-256 com o original;
 *   3. só se forem idênticos, grava a chave no registro.
 * Os bytes continuam no banco: a leitura passa a vir do R2, e o banco é a
 * rede de segurança até a limpeza. Pode rodar quantas vezes quiser — pula o
 * que já tem chave, e o que falhar fica para a próxima.
 *
 * **Limpar** só depois de: (a) tirar um backup do banco, (b) abrir alguns
 * arquivos na tela. Para cada registro com chave, confere de novo que o
 * objeto existe no R2 com o mesmo tamanho, e só então anula os bytes.
 *
 * Usa o client **sem** extensions: a cópia não é uma alteração de usuário, e
 * passar pela auditoria gravaria uma linha de "alteração" por arquivo.
 */
import { createHash } from 'node:crypto';
import { HeadObjectCommand } from '@aws-sdk/client-s3';
import { PrismaClient } from '@prisma/client';
import { abrir, clienteR2, guardar, type Categoria } from '../src/infrastructure/armazenamento/arquivos';

const db = new PrismaClient();

/** [model (delegate), coluna Bytes, coluna da chave, pasta no bucket, tipo] */
const ALVOS: [string, string, string, Categoria, string][] = [
  ['anexo', 'conteudo', 'chave', 'anexos', 'application/pdf'],
  ['documentoFiscal', 'arquivo', 'arquivoChave', 'notas', 'application/pdf'],
  ['entidadeBeneficiaria', 'estatutoArquivo', 'estatutoArquivoChave', 'entidades', 'application/pdf'],
  ['ataDiretoriaArquivo', 'arquivo', 'arquivoChave', 'atas', 'application/pdf'],
  ['membroConselho', 'ataArquivo', 'ataArquivoChave', 'atas', 'application/pdf'],
  ['documentoRegularidade', 'arquivo', 'arquivoChave', 'certidoes', 'application/pdf'],
  ['ajuste', 'termoCienciaArquivo', 'termoCienciaArquivoChave', 'ajustes', 'application/pdf'],
  ['ajuste', 'ajusteAssinadoArquivo', 'ajusteAssinadoArquivoChave', 'ajustes', 'application/pdf'],
  ['usuario', 'fotoArquivo', 'fotoArquivoChave', 'fotos', 'image/jpeg'],
];

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const modo = process.argv.includes('--limpar') ? 'limpar' : process.argv.includes('--seco') ? 'seco' : 'copiar';

type Delegate = {
  count(a: unknown): Promise<number>;
  findMany(a: unknown): Promise<Record<string, unknown>[]>;
  update(a: unknown): Promise<unknown>;
};

async function main() {
  const r2 = clienteR2();
  if (!r2 && modo !== 'seco') throw new Error('R2 não configurado no .env (R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_ANEXOS).');

  let ok = 0;
  let falhas = 0;
  for (const [model, bytes, chave, categoria, tipo] of ALVOS) {
    const d = (db as unknown as Record<string, Delegate>)[model];
    const faltam = await d.count({ where: { [bytes]: { not: null }, [chave]: null } });
    const migrados = await d.count({ where: { [bytes]: { not: null }, [chave]: { not: null } } });
    console.log(`${model}.${bytes}: ${faltam} a copiar, ${migrados} já no R2 com cópia no banco`);
    if (modo === 'seco') continue;

    if (modo === 'copiar') {
      // Em lotes: cada linha traz o arquivo inteiro para a memória.
      for (;;) {
        const lote = await d.findMany({
          where: { [bytes]: { not: null }, [chave]: null },
          select: { id: true, [bytes]: true },
          take: 10,
        });
        if (!lote.length) break;
        let avancou = false;
        for (const row of lote) {
          const original = row[bytes] as Uint8Array;
          try {
            const g = await guardar(categoria, Buffer.from(original), tipo);
            const volta = await abrir(null, g.chave);
            if (!volta || sha(volta) !== sha(original)) throw new Error('o arquivo que voltou do R2 é diferente do original');
            await d.update({ where: { id: row.id }, data: { [chave]: g.chave } });
            ok++;
            avancou = true;
          } catch (e) {
            falhas++;
            console.error(`  FALHOU ${model} ${row.id}: ${e instanceof Error ? e.message : e}`);
          }
        }
        // Se o lote inteiro falhou, parar — senão o laço pegaria os mesmos de novo.
        if (!avancou) break;
      }
    }

    if (modo === 'limpar') {
      const linhas = await d.findMany({
        where: { [bytes]: { not: null }, [chave]: { not: null } },
        select: { id: true, [chave]: true, [bytes]: true },
      });
      for (const row of linhas) {
        const tamanho = (row[bytes] as Uint8Array).length;
        try {
          const h = await r2!.cliente.send(new HeadObjectCommand({ Bucket: r2!.bucket, Key: row[chave] as string }));
          if (h.ContentLength !== tamanho) throw new Error(`tamanho no R2 (${h.ContentLength}) diferente do banco (${tamanho})`);
          await d.update({ where: { id: row.id }, data: { [bytes]: null } });
          ok++;
        } catch (e) {
          falhas++;
          console.error(`  NÃO LIMPOU ${model} ${row.id}: ${e instanceof Error ? e.message : e}`);
        }
      }
    }
  }

  if (modo !== 'seco') console.log(`\n${modo === 'limpar' ? 'Limpos' : 'Copiados e conferidos'}: ${ok}. Falhas: ${falhas}.`);
  await db.$disconnect();
  // O cliente S3 mantém conexões abertas, e sem isto o processo não termina.
  r2?.cliente.destroy();
  process.exit(falhas ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e instanceof Error ? e.message : e);
  await db.$disconnect();
  process.exit(1);
});
