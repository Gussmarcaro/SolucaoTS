import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, FileText, ListChecks, Loader2, Lock, LockOpen, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Combobox, type OpcaoCombo } from '@/components/ui/Combobox';
import { Input } from '@/components/ui/Input';
import { listarAjustes } from '@/services/ajustes.service';
import { extrairMensagemErro } from '@/services/http';
import {
  criarPeriodo,
  excluirPeriodo,
  fecharPeriodo,
  listarPeriodos,
  reabrirPeriodo,
} from '@/services/periodos.service';
import { dataBr } from '@/lib/masks';
import type { ListaPeriodos, PeriodoPrestacao } from '@/types/periodoPrestacao';

const CHAVE = 'periodos-prestacao:ajuste';

/**
 * Períodos da prestação de contas **ao concedente** — em geral um mês.
 *
 * Não é a prestação anual do Audesp (a outra aba). É o recorte em que a
 * entidade presta contas à prefeitura mês a mês: 14/12/2026 a 31/12/2026, depois
 * 01/01/2027 a 31/01/2027… De cada período saem o RP (Demonstrativo Integral) e
 * a relação das despesas contabilizadas, pagas e a pagar.
 *
 * **Fechar trava os lançamentos** com data dentro do período — despesa, pagamento,
 * receita e transferência. É o que mantém o RP entregue igual ao sistema. A
 * apropriação na prestação anual e a conciliação continuam livres.
 */
export function PeriodosPrestacao({ podeEditar }: { podeEditar: boolean }) {
  const [ajustes, setAjustes] = useState<OpcaoCombo[]>([]);
  const [ajusteId, setAjusteId] = useState(() => localStorage.getItem(CHAVE) ?? '');
  const [lista, setLista] = useState<ListaPeriodos | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [ocupado, setOcupado] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    listarAjustes({ page: 1, pageSize: 100, orderBy: 'codigoAjuste', orderDir: 'asc' })
      .then((r) => {
        if (!vivo) return;
        const ops = r.data.map((a) => ({
          value: a.id,
          label: `${a.descricaoResumida ?? a.codigoAjuste} — ${a.entidadeNome}`,
        }));
        setAjustes(ops);
        // O ajuste guardado pode ser de outro órgão (troca do suporte).
        if (ajusteId && !ops.some((o) => o.value === ajusteId)) setAjusteId('');
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const carregar = useCallback(async () => {
    if (!ajusteId) return setLista(null);
    setCarregando(true);
    setErro(null);
    try {
      const l = await listarPeriodos(ajusteId);
      setLista(l);
      setInicio(l.sugestao.inicio);
      setFim(l.sugestao.fim);
    } catch (e) {
      setErro(extrairMensagemErro(e, 'Não foi possível carregar os períodos.'));
    } finally {
      setCarregando(false);
    }
  }, [ajusteId]);

  useEffect(() => {
    if (ajusteId) localStorage.setItem(CHAVE, ajusteId);
    void carregar();
  }, [ajusteId, carregar]);

  async function agir(id: string, fn: () => Promise<unknown>, falha: string) {
    setOcupado(id);
    setErro(null);
    try {
      await fn();
      await carregar();
    } catch (e) {
      setErro(extrairMensagemErro(e, falha));
    } finally {
      setOcupado(null);
    }
  }

  const fechar = (p: PeriodoPrestacao) => {
    if (
      !window.confirm(
        `Fechar o período de ${dataBr(p.inicio)} a ${dataBr(p.fim)}?\n\n` +
          'Despesas, pagamentos, receitas e transferências com data dentro dele não poderão mais ser incluídos, ' +
          'alterados nem excluídos até o período ser reaberto.',
      )
    )
      return;
    void agir(p.id, () => fecharPeriodo(p.id), 'Não foi possível fechar o período.');
  };

  const reabrir = (p: PeriodoPrestacao) => {
    if (
      !window.confirm(
        `Reabrir o período de ${dataBr(p.inicio)} a ${dataBr(p.fim)}?\n\n` +
          'Os lançamentos dele voltam a poder ser alterados — e o RP já entregue pode deixar de bater com o sistema.',
      )
    )
      return;
    void agir(p.id, () => reabrirPeriodo(p.id), 'Não foi possível reabrir o período.');
  };

  const excluir = (p: PeriodoPrestacao) => {
    if (!window.confirm(`Excluir o período de ${dataBr(p.inicio)} a ${dataBr(p.fim)}?`)) return;
    void agir(p.id, () => excluirPeriodo(p.id), 'Não foi possível excluir o período.');
  };

  const incluir = () =>
    agir('novo', () => criarPeriodo({ ajusteId, inicio, fim }), 'Não foi possível incluir o período.');

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-ink-200 p-4 dark:border-ink-700">
        <div className="max-w-xl">
          <Combobox
            label="Parceria (ajuste)"
            name="ajusteId"
            value={ajusteId}
            onChange={setAjusteId}
            options={ajustes}
            placeholder="Escolha a parceria"
          />
        </div>
        <p className="mt-2 text-xs text-ink-500 dark:text-ink-400">
          A prestação de contas ao concedente, período a período — em geral o mês. De cada período saem o{' '}
          <strong>RP (Demonstrativo Integral)</strong> e a relação das despesas{' '}
          <strong>contabilizadas, pagas e a pagar</strong>. Fechar o período trava os lançamentos com data dentro
          dele, para o que foi entregue continuar batendo com o sistema.
        </p>
      </div>

      {erro && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {erro}
        </div>
      )}

      {ajusteId && carregando && !lista && (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
        </div>
      )}

      {ajusteId && lista && (
        <>
          <div className="overflow-x-auto rounded-xl border border-ink-200 dark:border-ink-700">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-ink-50/70 text-left text-[11px] uppercase tracking-wide text-ink-400 dark:bg-ink-800/40">
                <tr>
                  <th className="px-3 py-2 font-medium">Período</th>
                  <th className="px-3 py-2 font-medium">Situação</th>
                  <th className="px-3 py-2 font-medium">Relatórios</th>
                  <th className="px-3 py-2 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100 dark:divide-ink-800">
                {lista.periodos.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-ink-400">
                      Nenhum período cadastrado nesta parceria. Inclua o primeiro abaixo.
                    </td>
                  </tr>
                )}
                {lista.periodos.map((p) => {
                  const fechado = p.situacao === 'FECHADO';
                  return (
                    <tr key={p.id}>
                      <td className="px-3 py-2 tabular-nums text-ink-800 dark:text-ink-100">
                        {dataBr(p.inicio)} a {dataBr(p.fim)}
                      </td>
                      <td className="px-3 py-2">
                        {fechado ? (
                          <Badge tone="success">
                            <Lock className="h-3 w-3" />
                            Fechado{p.fechadoEm ? ` em ${dataBr(p.fechadoEm.slice(0, 10))}` : ''}
                          </Badge>
                        ) : (
                          <Badge tone="warning">Aberto</Badge>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-2">
                          <Link
                            to={`/prestacao-contas/periodos/${p.id}/demonstrativo`}
                            className="inline-flex items-center gap-1 text-brand-600 hover:underline dark:text-brand-300"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            RP
                          </Link>
                          <Link
                            to={`/prestacao-contas/periodos/${p.id}/despesas`}
                            className="inline-flex items-center gap-1 text-brand-600 hover:underline dark:text-brand-300"
                          >
                            <ListChecks className="h-3.5 w-3.5" />
                            Despesas (contabilizadas, pagas e a pagar)
                          </Link>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        {podeEditar && (
                          <div className="flex justify-end gap-1.5">
                            {fechado ? (
                              <Button size="sm" variant="secondary" disabled={ocupado === p.id} onClick={() => reabrir(p)}>
                                <LockOpen className="h-3.5 w-3.5" />
                                Reabrir
                              </Button>
                            ) : (
                              <>
                                <Button size="sm" disabled={ocupado === p.id} onClick={() => fechar(p)}>
                                  <Lock className="h-3.5 w-3.5" />
                                  Fechar
                                </Button>
                                <button
                                  type="button"
                                  title="Excluir o período"
                                  aria-label="Excluir o período"
                                  disabled={ocupado === p.id}
                                  onClick={() => excluir(p)}
                                  className="focus-ring rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {podeEditar && (
            <div className="flex flex-wrap items-end gap-3 rounded-xl border border-dashed border-ink-200 p-4 dark:border-ink-700">
              <div className="w-44">
                <Input label="Início" name="inicio" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
              </div>
              <div className="w-44">
                <Input label="Fim" name="fim" type="date" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} />
              </div>
              <Button onClick={incluir} disabled={!inicio || !fim || ocupado === 'novo'}>
                {ocupado === 'novo' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Incluir período
              </Button>
              <p className="basis-full text-xs text-ink-400">
                Já vem sugerido o período seguinte ao último (o primeiro começa na vigência). O usual é o mês inteiro;
                períodos não podem se sobrepor.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
