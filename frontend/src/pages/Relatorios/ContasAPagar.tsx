import { useEffect, useState } from 'react';
import { AlertTriangle, CalendarX } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { QuadroRelatorio, type ColunaRel } from './QuadroRelatorio';
import { relatorioContasAPagar } from '@/services/relatorios.service';
import { extrairMensagemErro } from '@/services/http';
import { dataBr, formatarMoeda, mascaraCpfCnpj } from '@/lib/masks';
import { TIPO_DOCUMENTO_FISCAL_LABEL, type TipoDocumentoFiscal } from '@/types/prestacaoBlocos';
import { ATALHOS, hojeLocal, janelaDoAtalho, type Atalho } from './janelasVencimento';
import type { ContaAPagar, RelatorioContasAPagar, SituacaoConta } from './tipos';

type FiltroSituacao = 'ABERTAS' | 'PAGAS' | 'TODAS';

const soma = (linhas: ContaAPagar[], f: (l: ContaAPagar) => number) => linhas.reduce((s, l) => s + f(l), 0);

/** Como a situação se lê na tela. Estado nunca anda só na cor: vai com texto. */
function rotuloSituacao(c: ContaAPagar): string {
  if (c.situacao === 'PAGA') return c.ultimoPagamento ? `Paga em ${dataBr(c.ultimoPagamento)}` : 'Paga';
  const parcial = c.parcial ? ' · parcial' : '';
  if (c.situacao === 'VENCIDA') {
    const n = Math.abs(c.dias ?? 0);
    return `Vencida há ${n} dia${n === 1 ? '' : 's'}${parcial}`;
  }
  if (c.situacao === 'VENCE_HOJE') return `Vence hoje${parcial}`;
  if (c.situacao === 'SEM_VENCIMENTO') return `Sem vencimento${parcial}`;
  const n = c.dias ?? 0;
  return `Em ${n} dia${n === 1 ? '' : 's'}${parcial}`;
}

const COR: Record<SituacaoConta, string> = {
  PAGA: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
  VENCIDA: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300',
  VENCE_HOJE: 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300',
  A_VENCER: 'bg-ink-100 text-ink-700 dark:bg-ink-800 dark:text-ink-200',
  SEM_VENCIMENTO: 'bg-ink-100 text-ink-500 dark:bg-ink-800 dark:text-ink-400',
};

/**
 * Contas a Pagar — as notas pela data de vencimento.
 *
 * Responde a pergunta do financeiro: "o que temos para pagar semana que
 * vem?", "e no mês que vem?". Os atalhos montam a janela; as datas continuam
 * editáveis para qualquer outro recorte.
 *
 * **O que fica fora da janela é avisado, sempre.** A pergunta "o que pago
 * semana que vem" não pode esconder o que já venceu e ninguém pagou — nem a
 * nota sem vencimento, que não cai em janela nenhuma. Os dois cartões no topo
 * existem para isso, e levam ao recorte com um clique.
 */
export function ContasAPagar({
  ajustes,
  ajusteId,
  onAjuste,
}: {
  ajustes: { value: string; label: string }[];
  ajusteId: string;
  onAjuste: (id: string) => void;
}) {
  const [hoje] = useState(() => hojeLocal());
  const [atalho, setAtalho] = useState<Atalho>('PROXIMOS_30');
  const [de, setDe] = useState(() => janelaDoAtalho('PROXIMOS_30', hojeLocal()).de);
  const [ate, setAte] = useState(() => janelaDoAtalho('PROXIMOS_30', hojeLocal()).ate);
  const [situacao, setSituacao] = useState<FiltroSituacao>('ABERTAS');
  const [dados, setDados] = useState<RelatorioContasAPagar | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const semVencimento = atalho === 'SEM_VENCIMENTO';

  function escolherAtalho(a: Atalho) {
    const j = janelaDoAtalho(a, hoje);
    setAtalho(a);
    setDe(j.de);
    setAte(j.ate);
    // "Vencidas" e "sem vencimento" só fazem sentido em aberto: paga não está
    // vencida, e a pergunta é sobre o que falta pagar.
    if (a === 'VENCIDAS' || a === 'SEM_VENCIMENTO') setSituacao('ABERTAS');
  }

  useEffect(() => {
    // Data pela metade (o usuário ainda digitando) não vai ao servidor.
    const valida = (s: string) => s === '' || /^\d{4}-\d{2}-\d{2}$/.test(s);
    if (!valida(de) || !valida(ate)) return;
    let vivo = true;
    setErro(null);
    setDados(null);
    relatorioContasAPagar({ de, ate, ajusteId: ajusteId || undefined, situacao, semVencimento, hoje })
      .then((d) => vivo && setDados(d))
      .catch((e) => vivo && setErro(extrairMensagemErro(e, 'Não foi possível montar o relatório.')));
    return () => {
      vivo = false;
    };
  }, [de, ate, ajusteId, situacao, semVencimento, hoje]);

  const colunas: ColunaRel<ContaAPagar>[] = [
    {
      chave: 'vencimento',
      rotulo: 'Vencimento',
      celula: (l) => <span className="tabular-nums">{l.dataVencimento ? dataBr(l.dataVencimento) : '—'}</span>,
      texto: (l) => (l.dataVencimento ? dataBr(l.dataVencimento) : ''),
      rodape: (ls) => `${ls.length} nota(s)`,
    },
    {
      chave: 'situacao',
      rotulo: 'Situação',
      celula: (l) => (
        <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${COR[l.situacao]}`}>
          {rotuloSituacao(l)}
        </span>
      ),
      texto: (l) => rotuloSituacao(l),
    },
    {
      chave: 'credor',
      rotulo: 'Credor',
      celula: (l) => (
        <>
          <span className="block font-medium text-ink-800 dark:text-ink-100">
            {l.credorNome ?? (l.folhaPagamento ? 'Folha de pagamento' : '(sem nome)')}
          </span>
          {l.credorNumeroDoc && (
            <span className="block font-mono text-[11px] text-ink-400">
              {l.credorTipoDoc} {mascaraCpfCnpj(l.credorNumeroDoc)}
            </span>
          )}
        </>
      ),
      texto: (l) => `${l.credorNome ?? ''}${l.credorNumeroDoc ? ` (${l.credorTipoDoc} ${l.credorNumeroDoc})` : ''}`,
    },
    {
      chave: 'documento',
      rotulo: 'Documento',
      celula: (l) => (
        <>
          <span className="block font-mono text-xs">{l.numero}</span>
          <span className="block text-[11px] text-ink-400">
            {l.folhaPagamento
              ? 'Folha'
              : l.tipoDocumento
                ? (TIPO_DOCUMENTO_FISCAL_LABEL[l.tipoDocumento as TipoDocumentoFiscal] ?? l.tipoDocumento)
                : `emitida ${dataBr(l.dataEmissao)}`}
          </span>
        </>
      ),
      texto: (l) => l.numero,
    },
    {
      chave: 'descricao',
      rotulo: 'Descrição',
      celula: (l) => <span className="text-ink-600 dark:text-ink-300">{l.descricao}</span>,
      texto: (l) => l.descricao,
    },
    ...(ajusteId
      ? []
      : [
          {
            chave: 'ajuste',
            rotulo: 'Ajuste',
            celula: (l: ContaAPagar) => (
              <span className="font-mono text-xs">{l.rateada ? 'Rateada' : (l.codigoAjuste ?? '—')}</span>
            ),
            texto: (l: ContaAPagar) => (l.rateada ? 'Rateada' : (l.codigoAjuste ?? '')),
          },
        ]),
    {
      chave: 'devido',
      rotulo: 'Valor líquido',
      alinhar: 'right',
      celula: (l) => formatarMoeda(l.valorDevido),
      texto: (l) => String(l.valorDevido),
      rodape: (ls) => formatarMoeda(soma(ls, (l) => l.valorDevido)),
    },
    {
      chave: 'pago',
      rotulo: 'Pago',
      alinhar: 'right',
      celula: (l) => formatarMoeda(l.pago),
      texto: (l) => String(l.pago),
      rodape: (ls) => formatarMoeda(soma(ls, (l) => l.pago)),
    },
    {
      chave: 'saldo',
      rotulo: 'A pagar',
      alinhar: 'right',
      celula: (l) => <span className="font-semibold">{formatarMoeda(l.saldo)}</span>,
      texto: (l) => String(l.saldo),
      rodape: (ls) => formatarMoeda(soma(ls, (l) => l.saldo)),
    },
  ];

  const fora = dados?.fora;

  return (
    <div className="space-y-4">
      {fora && (fora.vencidas.quantidade > 0 || fora.semVencimento.quantidade > 0) && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 print:hidden">
          {fora.vencidas.quantidade > 0 && (
            <button
              type="button"
              onClick={() => escolherAtalho('VENCIDAS')}
              className="focus-ring flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50/60 p-4 text-left dark:border-red-500/30 dark:bg-red-500/5"
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
              <span>
                <span className="block text-sm font-semibold text-ink-800 dark:text-ink-100">
                  {fora.vencidas.quantidade} nota(s) vencida(s) em aberto · {formatarMoeda(fora.vencidas.saldo)}
                </span>
                <span className="block text-xs text-ink-500 dark:text-ink-400">
                  Venceram e não foram pagas por inteiro. Clique para ver.
                </span>
              </span>
            </button>
          )}
          {fora.semVencimento.quantidade > 0 && (
            <button
              type="button"
              onClick={() => escolherAtalho('SEM_VENCIMENTO')}
              className="focus-ring flex items-start gap-3 rounded-2xl border border-ink-200 bg-white p-4 text-left dark:border-ink-700 dark:bg-ink-900"
            >
              <CalendarX className="mt-0.5 h-5 w-5 shrink-0 text-ink-400" />
              <span>
                <span className="block text-sm font-semibold text-ink-800 dark:text-ink-100">
                  {fora.semVencimento.quantidade} nota(s) em aberto sem vencimento ·{' '}
                  {formatarMoeda(fora.semVencimento.saldo)}
                </span>
                <span className="block text-xs text-ink-500 dark:text-ink-400">
                  Não aparecem em nenhuma janela. Informe o vencimento no lançamento da despesa.
                </span>
              </span>
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2 print:hidden">
        {ATALHOS.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => escolherAtalho(a.id)}
            className={`focus-ring rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              atalho === a.id
                ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300'
                : 'border-ink-200 text-ink-600 hover:bg-ink-50 dark:border-ink-700 dark:text-ink-300 dark:hover:bg-ink-800'
            }`}
          >
            {a.rotulo}
          </button>
        ))}
      </div>

      <QuadroRelatorio
        titulo="Contas a pagar"
        arquivo="contas-a-pagar"
        colunas={colunas}
        linhas={dados?.contas ?? null}
        erro={erro}
        vazio={
          semVencimento
            ? 'Nenhuma nota em aberto sem vencimento.'
            : situacao === 'PAGAS'
              ? 'Nenhuma nota paga com vencimento neste período.'
              : 'Nada a pagar com vencimento neste período.'
        }
        classeLinha={(l) =>
          l.situacao === 'VENCIDA'
            ? 'bg-red-50/60 dark:bg-red-500/5'
            : l.situacao === 'VENCE_HOJE'
              ? 'bg-amber-50/60 dark:bg-amber-500/5'
              : undefined
        }
      >
        <div className="w-full sm:w-80">
          <Select
            label="Ajuste"
            name="ajusteId"
            value={ajusteId}
            onChange={(e) => onAjuste(e.target.value)}
            options={ajustes}
            placeholder="Todos os ajustes"
          />
        </div>
        {!semVencimento && (
          <>
            <div className="w-full sm:w-44">
              <Input
                label="Vencimento de"
                name="de"
                type="date"
                value={de}
                onChange={(e) => {
                  setDe(e.target.value);
                  setAtalho('PERSONALIZADO');
                }}
              />
            </div>
            <div className="w-full sm:w-44">
              <Input
                label="até"
                name="ate"
                type="date"
                value={ate}
                onChange={(e) => {
                  setAte(e.target.value);
                  setAtalho('PERSONALIZADO');
                }}
              />
            </div>
          </>
        )}
        <div className="w-full sm:w-40">
          <Select
            label="Situação"
            name="situacao"
            value={situacao}
            onChange={(e) => setSituacao(e.target.value as FiltroSituacao)}
            options={[
              { value: 'ABERTAS', label: 'Em aberto' },
              { value: 'PAGAS', label: 'Pagas' },
              { value: 'TODAS', label: 'Todas' },
            ]}
          />
        </div>
      </QuadroRelatorio>

      <p className="text-xs text-ink-500 dark:text-ink-400">
        O valor é o <strong>líquido</strong> da nota (bruto menos retenções), que é o que o credor recebe — as
        retenções vão pela guia. Na nota rateada, com um ajuste escolhido, entra só a parcela dele.
      </p>
    </div>
  );
}
