import type { PeriodoPrestacao } from '@/core/periodoPrestacao/periodo';
import { sugerirProximo, validarPeriodo } from '@/core/periodoPrestacao/periodo';
import { BusinessError, NotFoundError } from '@/shared/errors';
import { contextoAtual } from '@/shared/contexto';

export interface DadosPeriodo {
  inicio: string;
  fim: string;
  observacao: string | null;
}

/** Porta dos períodos de prestação ao concedente. */
export interface IPeriodoPrestacaoRepository {
  /** O ajuste existe **neste órgão**? Devolve a vigência inicial. */
  ajuste(ajusteId: string): Promise<{ vigenciaInicial: string | null } | null>;
  listar(ajusteId: string): Promise<PeriodoPrestacao[]>;
  buscar(id: string): Promise<PeriodoPrestacao | null>;
  criar(ajusteId: string, dados: DadosPeriodo): Promise<PeriodoPrestacao>;
  atualizar(id: string, dados: DadosPeriodo): Promise<PeriodoPrestacao>;
  situacao(id: string, fechado: boolean, usuarioId: string | null): Promise<PeriodoPrestacao>;
  excluir(id: string): Promise<void>;
}

export interface PeriodoDTO {
  inicio?: unknown;
  fim?: unknown;
  observacao?: unknown;
}

/**
 * Períodos da prestação de contas ao concedente (mês a mês).
 *
 * **Fechado não se edita nem se exclui** — o caminho é reabrir, que fica
 * registrado na trilha de auditoria (é uma alteração de `situacao`). Editar
 * as datas de um período fechado mudaria o que foi prestado sem passar pelo
 * gesto que avisa que se está mexendo no passado.
 */
export class PeriodoPrestacaoUseCases {
  constructor(private readonly repo: IPeriodoPrestacaoRepository) {}

  private async garantirAjuste(ajusteId: string | undefined) {
    if (!ajusteId) throw new BusinessError('Escolha a parceria.');
    const a = await this.repo.ajuste(ajusteId);
    if (!a) throw new NotFoundError('Ajuste não encontrado.');
    return a;
  }

  private async garantir(id: string) {
    const p = await this.repo.buscar(id);
    if (!p) throw new NotFoundError('Período não encontrado.');
    return p;
  }

  private ler(dto: PeriodoDTO): DadosPeriodo {
    const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
    return {
      inicio: texto(dto.inicio),
      fim: texto(dto.fim),
      observacao: texto(dto.observacao) || null,
    };
  }

  async listar(ajusteId: string | undefined, hoje: string) {
    const a = await this.garantirAjuste(ajusteId);
    const periodos = await this.repo.listar(ajusteId!);
    return { periodos, sugestao: sugerirProximo(periodos, a.vigenciaInicial, hoje) };
  }

  async criar(ajusteId: string | undefined, dto: PeriodoDTO) {
    await this.garantirAjuste(ajusteId);
    const dados = this.ler(dto);
    validarPeriodo(dados, await this.repo.listar(ajusteId!));
    return this.repo.criar(ajusteId!, dados);
  }

  async atualizar(id: string, dto: PeriodoDTO) {
    const atual = await this.garantir(id);
    if (atual.situacao === 'FECHADO')
      throw new BusinessError('O período está fechado. Reabra-o para alterar as datas.');
    const dados = this.ler(dto);
    validarPeriodo({ id, ...dados }, await this.repo.listar(atual.ajusteId));
    return this.repo.atualizar(id, dados);
  }

  async fechar(id: string) {
    const atual = await this.garantir(id);
    if (atual.situacao === 'FECHADO') return atual;
    return this.repo.situacao(id, true, contextoAtual()?.usuarioId ?? null);
  }

  async reabrir(id: string) {
    const atual = await this.garantir(id);
    if (atual.situacao === 'ABERTO') return atual;
    return this.repo.situacao(id, false, null);
  }

  async excluir(id: string) {
    const atual = await this.garantir(id);
    if (atual.situacao === 'FECHADO')
      throw new BusinessError('O período está fechado. Reabra-o antes de excluir.');
    await this.repo.excluir(id);
  }
}
