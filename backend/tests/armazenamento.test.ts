import { describe, expect, it } from 'vitest';
import { abrir, armazenamentoExterno, descartar, guardar } from '../src/infrastructure/armazenamento/arquivos';

// Sem R2 no ambiente de teste: é o modo em que o sistema roda até a conta
// existir, e tem de se comportar exatamente como antes da mudança.
describe('armazenamento sem R2 configurado', () => {
  it('guarda no banco, como sempre', async () => {
    expect(armazenamentoExterno()).toBe(false);
    const pdf = Buffer.from('%PDF-1.4 teste');
    expect(await guardar('anexos', pdf)).toEqual({ bytes: pdf, chave: null });
  });

  it('lê do banco quando não há chave', async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    expect(await abrir(bytes, null)).toEqual(Buffer.from([1, 2, 3]));
    expect(await abrir(null, null)).toBeNull();
  });

  it('com chave e sem R2, usa a cópia do banco se houver; senão, falha', async () => {
    expect(await abrir(new Uint8Array([9]), 'anexos/2026/12/x')).toEqual(Buffer.from([9]));
    await expect(abrir(null, 'anexos/2026/12/x')).rejects.toThrow(/R2 não configurado/);
  });

  it('descartar sem R2 não faz nada', async () => {
    await expect(descartar('anexos/x')).resolves.toBeUndefined();
  });
});
