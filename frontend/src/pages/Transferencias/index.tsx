import { useEffect, useState } from 'react';
import { ArrowRight, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { GradeSimples } from '@/components/ui/GradeSimples';
import { AcoesGrade, IconBtn } from '@/components/ui/AcoesGrade';
import type { ColunaDef } from '@/hooks/useResizableColumns';
import { usePermissoes } from '@/contexts/PermissoesContext';
import { useAjusteExecucao } from '@/contexts/AjusteExecucaoContext';
import { transferenciasApi } from '@/services/transferencias.service';
import { extrairMensagemErro } from '@/services/http';
import { dataBr, formatarMoeda } from '@/lib/masks';
import { ROTULO_SENTIDO, rotuloContaTransf, sentidoDaTransferencia, type Transferencia } from '@/types/transferencia';
import { TransferenciaForm } from './TransferenciaForm';

type ModalState =
  | { tipo: 'fechado' }
  | { tipo: 'form'; item: Transferencia | null }
  | { tipo: 'excluir'; item: Transferencia };

const COLUNAS: ColunaDef[] = [
  { key: 'acoes', label: 'Ações', width: 100, minWidth: 90, align: 'center', movivel: false },
  { key: 'data', label: 'Data', width: 120, sortKey: 'data' },
  { key: 'sentido', label: 'Sentido', width: 120, sortKey: 'sentido' },
  { key: 'contas', label: 'De → Para', width: 380 },
  { key: 'valor', label: 'Valor', width: 150, align: 'right', sortKey: 'valor' },
  { key: 'conciliacao', label: 'Conciliação', width: 140 },
  { key: 'descricao', label: 'Descrição', width: 260, sortKey: 'descricao' },
];

const sentidoDe = (t: Transferencia) => ROTULO_SENTIDO[sentidoDaTransferencia(t.origem.contaTipo, t.destino.contaTipo)];

/**
 * Transferências entre contas — Execução → Financeiro.
 *
 * O caso que a criou: o Banco do Brasil aplica sozinho o saldo da conta
 * corrente ("BB Rende Fácil") e resgata quando entra um débito. No extrato isso
 * vira dezenas de linhas por mês que não são pagamento nem receita, e que
 * ficavam pendentes na conciliação.
 *
 * **O caminho comum não é esta tela** — é o atalho "Lançar como transferência"
 * na Conciliação, que cria a transferência a partir da linha do extrato e já a
 * concilia. Esta tela é para conferir, para a transferência que ainda não
 * apareceu no extrato e para corrigir a descrição.
 *
 * Não vai ao Tribunal: o dinheiro continua sendo da parceria. O que ela muda é
 * o saldo de cada conta, que a Disponibilidade da prestação sugere separado
 * para a corrente e para a aplicação.
 */
export function Transferencias() {
  const { pode } = usePermissoes();
  const podeEditar = pode('EXECUCAO_TRANSFERENCIAS', 'EDICAO');
  const { ajusteId } = useAjusteExecucao();

  const [lista, setLista] = useState<Transferencia[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalState>({ tipo: 'fechado' });
  const [refreshKey, setRefreshKey] = useState(0);
  const [processando, setProcessando] = useState(false);

  useEffect(() => {
    if (!ajusteId) return;
    let vivo = true;
    setCarregando(true);
    transferenciasApi
      .listar(ajusteId)
      .then((r) => vivo && setLista(r))
      .catch((e) => vivo && setErro(extrairMensagemErro(e, 'Falha ao carregar as transferências.')))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [refreshKey, ajusteId]);

  const recarregar = () => {
    setModal({ tipo: 'fechado' });
    setRefreshKey((k) => k + 1);
  };

  async function excluir() {
    if (modal.tipo !== 'excluir') return;
    setProcessando(true);
    setErro(null);
    try {
      await transferenciasApi.excluir(modal.item.id);
      recarregar();
    } catch (e) {
      setErro(extrairMensagemErro(e, 'Não foi possível excluir.'));
    } finally {
      setProcessando(false);
    }
  }

  const aplicado = lista.reduce((s, t) => s + (sentidoDaTransferencia(t.origem.contaTipo, t.destino.contaTipo) === 'APLICACAO' ? t.valor : 0), 0);
  const resgatado = lista.reduce((s, t) => s + (sentidoDaTransferencia(t.origem.contaTipo, t.destino.contaTipo) === 'RESGATE' ? t.valor : 0), 0);

  return (
    <>
      <PageHeader
        title="Transferências entre Contas"
        subtitle="Aplicações, resgates e transferências entre contas desta parceria. Não são receita nem despesa: mudam o saldo de cada conta."
        actions={
          podeEditar && (
            <Button variant="success" onClick={() => setModal({ tipo: 'form', item: null })}>
              <Plus className="h-4 w-4" />
              Nova Transferência
            </Button>
          )
        }
      />

      {lista.length > 0 && (
        <p className="mb-3 text-sm text-ink-500 dark:text-ink-400">
          {lista.length} transferência(s) · aplicado {formatarMoeda(aplicado)} · resgatado {formatarMoeda(resgatado)}
        </p>
      )}

      <GradeSimples
        storageKey="@SolucaoTS:grid:transferencias:v1"
        colunas={COLUNAS}
        dados={lista}
        chave={(t) => t.id}
        carregando={carregando}
        erro={modal.tipo === 'excluir' ? null : erro}
        vazio='Nenhuma transferência lançada. Na Conciliação Bancária, marque as linhas "BB RENDE FÁCIL" do extrato e use "Lançar como transferência".'
        onDuploClique={(t) => podeEditar && setModal({ tipo: 'form', item: t })}
        valorOrdenacao={(campo, t) => {
          if (campo === 'data') return t.data;
          if (campo === 'sentido') return sentidoDe(t);
          if (campo === 'valor') return t.valor;
          if (campo === 'descricao') return t.descricao;
          return null;
        }}
        renderCell={(coluna, t) => {
          switch (coluna) {
            case 'acoes':
              return (
                <AcoesGrade recurso="EXECUCAO_TRANSFERENCIAS">
                  <IconBtn exige="EDICAO" title="Editar" onClick={() => setModal({ tipo: 'form', item: t })}>
                    <Pencil className="h-4 w-4" />
                  </IconBtn>
                  <IconBtn exige="TOTAL" title="Excluir" danger onClick={() => setModal({ tipo: 'excluir', item: t })}>
                    <Trash2 className="h-4 w-4" />
                  </IconBtn>
                </AcoesGrade>
              );
            case 'data':
              return <span className="block truncate tabular-nums text-ink-600 dark:text-ink-300">{dataBr(t.data)}</span>;
            case 'sentido':
              return <span className="block truncate text-ink-700 dark:text-ink-200">{sentidoDe(t)}</span>;
            case 'contas':
              return (
                <span className="flex min-w-0 items-center gap-1.5 text-ink-600 dark:text-ink-300">
                  <span className="truncate" title={rotuloContaTransf(t.origem)}>{rotuloContaTransf(t.origem)}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-400" />
                  <span className="truncate" title={rotuloContaTransf(t.destino)}>{rotuloContaTransf(t.destino)}</span>
                </span>
              );
            case 'valor':
              return <span className="block truncate tabular-nums text-ink-700 dark:text-ink-200">{formatarMoeda(t.valor)}</span>;
            case 'conciliacao': {
              const pares = [t.grupoOrigem && `P${t.grupoOrigem.numero}`, t.grupoDestino && `P${t.grupoDestino.numero}`].filter(Boolean);
              return (
                <span className="block truncate text-xs text-ink-500 dark:text-ink-400">
                  {pares.length ? `Conciliada (${pares.join(', ')})` : 'A conciliar'}
                </span>
              );
            }
            case 'descricao':
              return (
                <span className="block truncate text-ink-500 dark:text-ink-400" title={t.descricao ?? ''}>
                  {t.descricao ?? '—'}
                </span>
              );
            default:
              return null;
          }
        }}
      />

      <p className="mt-3 text-xs text-ink-400">
        O <strong>rendimento</strong> da aplicação não é transferência: é receita (aplicações financeiras) e se lança em
        Execução → Financeiro → Receitas.
      </p>

      <Modal
        open={modal.tipo === 'form'}
        onClose={() => setModal({ tipo: 'fechado' })}
        title={modal.tipo === 'form' && modal.item ? 'Editar Transferência' : 'Nova Transferência'}
        size="lg"
      >
        {modal.tipo === 'form' && ajusteId && (
          <TransferenciaForm
            ajusteId={ajusteId}
            item={modal.item}
            onSuccess={recarregar}
            onCancel={() => setModal({ tipo: 'fechado' })}
          />
        )}
      </Modal>

      <Modal
        open={modal.tipo === 'excluir'}
        onClose={() => setModal({ tipo: 'fechado' })}
        title="Excluir transferência"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModal({ tipo: 'fechado' })} disabled={processando}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={excluir} disabled={processando}>
              {processando && <Loader2 className="h-4 w-4 animate-spin" />}
              Excluir
            </Button>
          </>
        }
      >
        {modal.tipo === 'excluir' && (
          <div className="space-y-3">
            <p className="text-sm text-ink-600 dark:text-ink-300">
              Excluir a transferência de{' '}
              <span className="font-semibold text-ink-900 dark:text-ink-50">{formatarMoeda(modal.item.valor)}</span> de{' '}
              {dataBr(modal.item.data)}?
            </p>
            <p className="text-xs text-ink-400">
              Transferência conciliada não se exclui: desfaça o par na Conciliação Bancária antes.
            </p>
            {erro && <p className="text-sm font-medium text-red-500">{erro}</p>}
          </div>
        )}
      </Modal>
    </>
  );
}
