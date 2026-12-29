import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, Lock, Printer } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { QuadrosDespesa } from '@/pages/Relatorios/QuadrosDespesa';
import { despesasDoPeriodo } from '@/services/periodos.service';
import { extrairMensagemErro } from '@/services/http';
import { dataBr } from '@/lib/masks';
import type { RelatorioDespesas } from '@/pages/Relatorios/tipos';
import type { PeriodoPrestacao } from '@/types/periodoPrestacao';

/**
 * Despesas contabilizadas, pagas e a pagar de um período de prestação.
 *
 * Os mesmos três quadros de Relatórios → Despesas do período, com o recorte
 * **fixado** pelo período e pelo ajuste dele: quem presta contas do mês não
 * redigita datas, e o que imprime é exatamente o que o RP do mesmo período soma.
 */
export function DespesasPeriodoPagina() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [dados, setDados] = useState<{ periodo: PeriodoPrestacao; relatorio: RelatorioDespesas } | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    despesasDoPeriodo(id!)
      .then((d) => vivo && setDados(d))
      .catch((e) => vivo && setErro(extrairMensagemErro(e, 'Não foi possível carregar as despesas do período.')));
    return () => {
      vivo = false;
    };
  }, [id]);

  const p = dados?.periodo;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 print:hidden">
        <Button variant="secondary" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </Button>
        <Button onClick={() => window.print()} disabled={!dados}>
          <Printer className="h-4 w-4" />
          Imprimir
        </Button>
      </div>

      {!dados && !erro && (
        <div className="flex min-h-[30vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
        </div>
      )}

      {p && (
        <div>
          <h1 className="text-lg font-semibold text-ink-900 dark:text-ink-50">
            Despesas do período de {dataBr(p.inicio)} a {dataBr(p.fim)}
          </h1>
          <p className="flex items-center gap-1.5 text-sm text-ink-500 dark:text-ink-400">
            {p.situacao === 'FECHADO' ? (
              <>
                <Lock className="h-3.5 w-3.5" /> Período fechado — os números não mudam sem reabri-lo.
              </>
            ) : (
              'Período aberto — os números ainda podem mudar com novos lançamentos.'
            )}
          </p>
        </div>
      )}

      {(dados || erro) && <QuadrosDespesa dados={dados?.relatorio ?? null} erro={erro} ajusteEscolhido="periodo" />}
    </div>
  );
}
