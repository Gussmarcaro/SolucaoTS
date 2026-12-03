import type { ITransferenciaRepository, Transferencia } from './ITransferenciaRepository';
import { errosDaTransferencia } from '@/core/transferencia/transferencia';
import { parseDataISO } from '@/shared/datas';
import { BusinessError, NotFoundError } from '@/shared/errors';

export interface TransferenciaDTO {
  ajusteId?: string;
  data?: string;
  valor?: number | string;
  origemContaId?: string;
  destinoContaId?: string;
  descricao?: string | null;
}

/** Valor da tela: número, ou texto em padrão brasileiro ("1.234,56"). */
function numero(v: unknown): number {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string' || !v.trim()) return NaN;
  const t = v.trim();
  return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
}

/**
 * Transferências entre contas da mesma parceria — Execução → Financeiro.
 *
 * A regra de validação fica no core (`errosDaTransferencia`); aqui entram as
 * duas que dependem do estado gravado: **a transferência conciliada não muda
 * de valor, data ou conta, e não se exclui**. O par de conciliação afirma que
 * aquele dinheiro, naquela data, apareceu no extrato; mexer num dos lados
 * deixaria o par afirmando algo que já não é verdade. O caminho é desfazer o
 * par na Conciliação, corrigir e conciliar de novo — a descrição continua
 * editável, porque não muda nada que o banco tenha testemunhado.
 */
export class TransferenciaUseCases {
  constructor(private readonly repo: ITransferenciaRepository) {}

  async listar(ajusteId: string | undefined): Promise<Transferencia[]> {
    if (!ajusteId) throw new BusinessError('Escolha a parceria para listar as transferências.');
    return this.repo.listar(ajusteId);
  }

  async contas(ajusteId: string | undefined) {
    if (!ajusteId) throw new BusinessError('Escolha a parceria.');
    return this.repo.contasDoAjuste(ajusteId);
  }

  async criar(dto: TransferenciaDTO): Promise<Transferencia> {
    return this.repo.criar(await this.validar(dto));
  }

  async atualizar(id: string, dto: TransferenciaDTO): Promise<Transferencia> {
    const atual = await this.repo.buscarPorId(id);
    if (!atual) throw new NotFoundError('Transferência não encontrada.');
    const dados = await this.validar({ ...dto, ajusteId: atual.ajusteId });

    if (atual.grupoOrigem || atual.grupoDestino) {
      const mudou =
        dados.data.toISOString().slice(0, 10) !== atual.data ||
        Math.round(dados.valor * 100) !== Math.round(atual.valor * 100) ||
        dados.origemContaId !== atual.origem.id ||
        dados.destinoContaId !== atual.destino.id;
      if (mudou)
        throw new BusinessError(
          `Esta transferência está conciliada (${rotuloPares(atual)}). Desfaça o par na Conciliação Bancária antes de mudar data, valor ou contas — a descrição pode ser alterada.`,
        );
    }
    return this.repo.atualizar(id, dados);
  }

  async excluir(id: string): Promise<void> {
    const atual = await this.repo.buscarPorId(id);
    if (!atual) throw new NotFoundError('Transferência não encontrada.');
    if (atual.grupoOrigem || atual.grupoDestino)
      throw new BusinessError(
        `Esta transferência está conciliada (${rotuloPares(atual)}). Desfaça o par na Conciliação Bancária antes de excluí-la.`,
      );
    await this.repo.excluir(id);
  }

  private async validar(dto: TransferenciaDTO) {
    const ajusteId = dto.ajusteId?.trim();
    if (!ajusteId) throw new BusinessError('Informe a parceria da transferência.');

    const contas = await this.repo.contasDoAjuste(ajusteId);
    const origem = contas.find((c) => c.id === dto.origemContaId) ?? null;
    const destino = contas.find((c) => c.id === dto.destinoContaId) ?? null;
    const valor = numero(dto.valor);
    const data = typeof dto.data === 'string' ? dto.data.trim() : null;

    const erros = errosDaTransferencia(
      {
        data,
        valor,
        // Conta pedida e não encontrada entre as do ajuste: o core diz por quê.
        origem: origem ?? (dto.origemContaId ? fantasma(dto.origemContaId) : null),
        destino: destino ?? (dto.destinoContaId ? fantasma(dto.destinoContaId) : null),
      },
      contas,
    );
    if (erros.length) throw new BusinessError(erros.join(' '));

    return {
      ajusteId,
      data: parseDataISO(data!),
      valor: Math.round(valor * 100) / 100,
      origemContaId: origem!.id,
      destinoContaId: destino!.id,
      descricao: dto.descricao?.trim() || null,
    };
  }
}

/** Conta que não está entre as do ajuste — só para o core apontar o motivo. */
const fantasma = (id: string) => ({ id, banco: null, agencia: null, conta: null, contaTipo: null, fonteRecursoTipo: null });

const rotuloPares = (t: Transferencia) =>
  [t.grupoOrigem && `P${t.grupoOrigem.numero}`, t.grupoDestino && `P${t.grupoDestino.numero}`].filter(Boolean).join(' e ');
