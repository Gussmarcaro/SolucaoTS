import { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeftRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { enterComoTab } from '@/lib/enterComoTab';
import { FONTE_RECURSO } from '@/lib/dominiosFaseV';
import { mascaraMoeda, moedaParaNumero, numeroParaMascaraMoeda } from '@/lib/masks';
import { transferenciasApi } from '@/services/transferencias.service';
import { extrairMensagemErro } from '@/services/http';
import {
  ROTULO_SENTIDO,
  rotuloContaTransf,
  sentidoDaTransferencia,
  type ContaDaTransferencia,
  type Transferencia,
} from '@/types/transferencia';

const rotuloFonte = (codigo: number | null) =>
  codigo == null ? 'sem fonte' : (FONTE_RECURSO.find((f) => f.value === String(codigo))?.label ?? String(codigo));

/**
 * O formulário da transferência. As contas oferecidas são só as que a parceria
 * declara — transferir para fora dela é despesa ou devolução, não transferência.
 *
 * Na transferência conciliada, data, valor e contas ficam travados: o par
 * afirma que aquele dinheiro, naquela data, apareceu no extrato. A descrição
 * continua editável.
 */
export function TransferenciaForm({
  ajusteId,
  item,
  onSuccess,
  onCancel,
}: {
  ajusteId: string;
  item: Transferencia | null;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [contas, setContas] = useState<ContaDaTransferencia[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [data, setData] = useState(item?.data ?? '');
  const [valor, setValor] = useState(item ? numeroParaMascaraMoeda(item.valor) : '');
  const [origemId, setOrigemId] = useState(item?.origem.id ?? '');
  const [destinoId, setDestinoId] = useState(item?.destino.id ?? '');
  const [descricao, setDescricao] = useState(item?.descricao ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const travada = !!(item && (item.grupoOrigem || item.grupoDestino));

  useEffect(() => {
    let vivo = true;
    transferenciasApi
      .contas(ajusteId)
      .then((r) => {
        if (!vivo) return;
        setContas(r);
        // Na nova, semeia o caso comum: da corrente para a aplicação.
        if (!item) {
          const cc = r.find((c) => (c.contaTipo ?? 1) === 1);
          const ap = r.find((c) => c.contaTipo === 2 && (!cc || c.fonteRecursoTipo === cc.fonteRecursoTipo));
          if (cc) setOrigemId(cc.id);
          if (ap) setDestinoId(ap.id);
        }
      })
      .catch(() => vivo && setContas([]))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [ajusteId, item]);

  const origem = contas.find((c) => c.id === origemId) ?? null;
  const destino = contas.find((c) => c.id === destinoId) ?? null;
  const opcoes = contas.map((c) => ({ value: c.id, label: `${rotuloContaTransf(c)} · ${rotuloFonte(c.fonteRecursoTipo)}` }));

  async function submeter(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    if (!data || !origemId || !destinoId || moedaParaNumero(valor) <= 0)
      return setErro('Preencha data, valor, conta de origem e de destino.');
    if (origemId === destinoId) return setErro('A conta de origem e a de destino são a mesma.');
    setSalvando(true);
    try {
      const payload = {
        ajusteId,
        data,
        valor: moedaParaNumero(valor),
        origemContaId: origemId,
        destinoContaId: destinoId,
        descricao: descricao.trim() || null,
      };
      if (item) await transferenciasApi.atualizar(item.id, payload);
      else await transferenciasApi.criar(payload);
      onSuccess();
    } catch (e) {
      setErro(extrairMensagemErro(e, 'Não foi possível salvar.'));
    } finally {
      setSalvando(false);
    }
  }

  if (carregando)
    return (
      <div className="py-8 text-center">
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-brand-500" />
      </div>
    );

  if (contas.length < 2)
    return (
      <div className="space-y-3 text-sm text-ink-600 dark:text-ink-300">
        <p>
          A transferência é entre duas contas desta parceria, e ela declara{' '}
          {contas.length === 0 ? 'nenhuma conta do cadastro' : 'só uma conta do cadastro'}.
        </p>
        <p className="text-xs text-ink-400">
          Para a aplicação automática do Banco do Brasil, cadastre a conta de aplicação em Cadastro → Financeiro → Contas
          Bancárias (mesmo número da corrente, tipo <strong>Investimento</strong>, mesma fonte) e declare-a em Ajuste → Fontes
          de Recursos e Contas.
        </p>
        <div className="flex justify-end">
          <Button variant="secondary" onClick={onCancel}>Fechar</Button>
        </div>
      </div>
    );

  return (
    <form onSubmit={submeter} onKeyDown={enterComoTab} className="space-y-4">
      {erro && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{erro}</span>
        </div>
      )}
      {travada && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
          Conciliada com o extrato: data, valor e contas só mudam depois de desfazer o par na Conciliação Bancária.
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="Data *" name="data" type="date" value={data} onChange={(e) => setData(e.target.value)} disabled={travada} />
        <Input
          label="Valor (R$) *"
          name="valor"
          value={valor}
          onChange={(e) => setValor(mascaraMoeda(e.target.value))}
          placeholder="0,00"
          inputMode="numeric"
          disabled={travada}
        />
        <Select
          label="De (conta de origem) *"
          name="origem"
          value={origemId}
          onChange={(e) => setOrigemId(e.target.value)}
          options={opcoes}
          placeholder="Escolha..."
          disabled={travada}
        />
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Select
              label="Para (conta de destino) *"
              name="destino"
              value={destinoId}
              onChange={(e) => setDestinoId(e.target.value)}
              options={opcoes}
              placeholder="Escolha..."
              disabled={travada}
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            title="Inverter (aplicação ↔ resgate)"
            disabled={travada}
            onClick={() => {
              setOrigemId(destinoId);
              setDestinoId(origemId);
            }}
          >
            <ArrowLeftRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="sm:col-span-2">
          <Input
            label="Descrição"
            name="descricao"
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Ex.: BB RENDE FÁCIL"
          />
        </div>
      </div>
      {origem && destino && origem.id !== destino.id && (
        <p className="text-xs text-ink-500 dark:text-ink-400">
          <strong>{ROTULO_SENTIDO[sentidoDaTransferencia(origem.contaTipo, destino.contaTipo)]}</strong>: sai de{' '}
          {rotuloContaTransf(origem)} e entra em {rotuloContaTransf(destino)}. Não é receita nem despesa — muda o saldo de
          cada conta na Disponibilidade.
          {origem.fonteRecursoTipo != null &&
            destino.fonteRecursoTipo != null &&
            origem.fonteRecursoTipo !== destino.fonteRecursoTipo && (
              <span className="mt-1 block text-red-600 dark:text-red-400">
                As duas contas são de fontes diferentes — o servidor vai recusar.
              </span>
            )}
        </p>
      )}
      <div className="flex items-center justify-end gap-2 pt-1">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={salvando}>
          Cancelar
        </Button>
        <Button type="submit" disabled={salvando}>
          {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
          {salvando ? 'Salvando...' : 'Salvar'}
        </Button>
      </div>
    </form>
  );
}
