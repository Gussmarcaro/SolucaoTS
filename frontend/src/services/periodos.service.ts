import { http } from './http';
import type { ListaPeriodos, PeriodoPrestacao } from '@/types/periodoPrestacao';
import type { DemonstrativoIntegral } from '@/types/demonstrativo';
import type { RelatorioDespesas } from '@/pages/Relatorios/tipos';

/** "Hoje" do usuário, para a sugestão do primeiro período. */
const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export async function listarPeriodos(ajusteId: string): Promise<ListaPeriodos> {
  const { data } = await http.get<ListaPeriodos>('/periodos-prestacao', { params: { ajusteId, hoje: hoje() } });
  return data;
}

export async function criarPeriodo(p: { ajusteId: string; inicio: string; fim: string; observacao?: string | null }) {
  const { data } = await http.post<PeriodoPrestacao>('/periodos-prestacao', p);
  return data;
}

export async function atualizarPeriodo(id: string, p: { inicio: string; fim: string; observacao?: string | null }) {
  const { data } = await http.put<PeriodoPrestacao>(`/periodos-prestacao/${id}`, p);
  return data;
}

export async function fecharPeriodo(id: string) {
  const { data } = await http.post<PeriodoPrestacao>(`/periodos-prestacao/${id}/fechar`);
  return data;
}

export async function reabrirPeriodo(id: string) {
  const { data } = await http.post<PeriodoPrestacao>(`/periodos-prestacao/${id}/reabrir`);
  return data;
}

export async function excluirPeriodo(id: string) {
  await http.delete(`/periodos-prestacao/${id}`);
}

/** ANEXO RP (Demonstrativo Integral) do período. `saldoAnterior` como no anual. */
export async function demonstrativoDoPeriodo(id: string, saldoAnterior?: string): Promise<DemonstrativoIntegral> {
  const { data } = await http.get<DemonstrativoIntegral>(`/periodos-prestacao/${id}/demonstrativo`, {
    params: { saldoAnterior: saldoAnterior || undefined },
  });
  return data;
}

/** Despesas contabilizadas, pagas e a pagar do período. */
export async function despesasDoPeriodo(id: string): Promise<{ periodo: PeriodoPrestacao; relatorio: RelatorioDespesas }> {
  const { data } = await http.get(`/periodos-prestacao/${id}/despesas`);
  return data;
}
