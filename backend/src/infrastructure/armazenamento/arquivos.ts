import { createHash, randomUUID } from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { registrar } from '@/shared/log';

/**
 * A tomada única por onde todo arquivo do sistema entra e sai.
 *
 * **Por quê.** Até dezembro de 2026 os arquivos (anexos, notas, estatutos,
 * atas, fotos…) moravam em colunas `Bytes` do banco: 85% do banco eram PDFs.
 * O backup diário inchou de 6 MB para 127 MB e deixou de caber no e-mail — e
 * foram 17 dias sem cópia fora do servidor. Agora o arquivo vai para o
 * Cloudflare R2 (protocolo S3) e o banco guarda só a **chave** dele.
 *
 * **Dois modos, escolhidos pelo `.env`.**
 * - Com `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` e
 *   `R2_BUCKET_ANEXOS`: grava no R2.
 * - Sem eles (desenvolvimento, CI, ou antes de a conta existir): **continua
 *   gravando no banco**, como sempre. Publicar este código não muda nada até
 *   alguém configurar o R2.
 *
 * **Leitura nos dois lugares**, durante a migração: com chave, lê do R2; sem
 * chave, lê do banco. Se o R2 falhar e o banco ainda tiver a cópia antiga
 * (antes da limpeza), usa a do banco — melhor abrir o PDF do que dar erro.
 */

export type Categoria = 'anexos' | 'notas' | 'entidades' | 'atas' | 'certidoes' | 'ajustes' | 'fotos';

let cliente: S3Client | null | undefined;
let bucket = '';

function r2(): S3Client | null {
  if (cliente !== undefined) return cliente;
  const endpoint = process.env.R2_ENDPOINT?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  bucket = process.env.R2_BUCKET_ANEXOS?.trim() ?? '';
  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
    cliente = null;
    return cliente;
  }
  cliente = new S3Client({ region: 'auto', endpoint, credentials: { accessKeyId, secretAccessKey } });
  registrar('info', 'armazenamento-configurado', { destino: 'r2', bucket });
  return cliente;
}

/** O R2 está configurado? Sem ele, os arquivos continuam no banco. */
export function armazenamentoExterno(): boolean {
  return r2() !== null;
}

export interface Guardado {
  /** Vai para a coluna `Bytes`: nulo quando o arquivo foi para o R2. */
  bytes: Buffer | null;
  /** Vai para a coluna `…Chave`: nulo no modo banco. */
  chave: string | null;
}

/** Grava o arquivo. Devolve o que pôr nas duas colunas. */
export async function guardar(categoria: Categoria, conteudo: Buffer, tipo = 'application/octet-stream'): Promise<Guardado> {
  const c = r2();
  if (!c) return { bytes: conteudo, chave: null };
  const agora = new Date();
  const chave = `${categoria}/${agora.getUTCFullYear()}/${String(agora.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}`;
  await c.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: chave,
      Body: conteudo,
      ContentType: tipo,
      // O R2 confere a integridade do que chegou contra isto.
      ChecksumSHA256: createHash('sha256').update(conteudo).digest('base64'),
    }),
  );
  return { bytes: null, chave };
}

/** Lê o arquivo de onde ele estiver. Nulo quando não há arquivo. */
export async function abrir(bytes: Uint8Array | null | undefined, chave: string | null | undefined): Promise<Buffer | null> {
  if (chave) {
    const c = r2();
    try {
      if (!c) throw new Error('R2 não configurado, mas o registro aponta para ele');
      const r = await c.send(new GetObjectCommand({ Bucket: bucket, Key: chave }));
      return Buffer.from(await r.Body!.transformToByteArray());
    } catch (err) {
      registrar('erro', 'armazenamento-leitura-falhou', {
        chave,
        erro: err instanceof Error ? err.message : String(err),
        usouCopiaDoBanco: !!bytes,
      });
      if (bytes) return Buffer.from(bytes);
      throw err;
    }
  }
  return bytes ? Buffer.from(bytes) : null;
}

/**
 * Apaga do R2 o arquivo trocado ou removido. Melhor esforço: o registro no
 * banco já foi alterado, e um arquivo órfão no bucket só ocupa espaço — o
 * versionamento do bucket guarda a versão anterior de qualquer forma.
 */
export async function descartar(chave: string | null | undefined): Promise<void> {
  if (!chave) return;
  const c = r2();
  if (!c) return;
  try {
    await c.send(new DeleteObjectCommand({ Bucket: bucket, Key: chave }));
  } catch (err) {
    registrar('aviso', 'armazenamento-descarte-falhou', { chave, erro: err instanceof Error ? err.message : String(err) });
  }
}

/** Para a migração: o mesmo cliente, sem expor a configuração. */
export function clienteR2(): { cliente: S3Client; bucket: string } | null {
  const c = r2();
  return c ? { cliente: c, bucket } : null;
}
