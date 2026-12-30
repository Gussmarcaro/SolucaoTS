import { useEffect, useState } from 'react';
import { FileText, Loader2, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { GradeSimples } from '@/components/ui/GradeSimples';
import type { ColunaDef } from '@/hooks/useResizableColumns';
import { formatarMoeda, nomeMes } from '@/lib/masks';
import { extrairMensagemErro } from '@/services/http';
import { importarPlano, limparPlano, listarPlano } from '@/services/ajusteCsv.service';
import type { PlanoItem } from '@/types/ajusteCsv';
import { ImportadorCsv } from './ImportadorCsv';
import { PlanoDigitado } from './PlanoDigitado';
import { ConfirmarExclusao } from './TermosAditivosTab';

const COLUNAS: ColunaDef[] = [
  { key: 'categoria', label: 'Categoria', width: 220, sortKey: 'categoria' },
  { key: 'subcategoria', label: 'Subcategoria', width: 260, sortKey: 'subcategoria' },
  { key: 'competencia', label: 'Competência', width: 150, sortKey: 'competencia' },
  { key: 'valor', label: 'Valor', width: 170, align: 'right', sortKey: 'valor' },
];

export function PlanoAplicacaoTab({
  ajusteId,
  vigenciaInicial,
  vigenciaFinal,
  valorDoAjuste,
}: {
  ajusteId: string;
  /** A vigência decide quantas competências o exercício tem — ver `PlanoDigitado`. */
  vigenciaInicial: string | null;
  vigenciaFinal: string | null;
  /** Quanto o ajuste vale hoje — é contra ele que o total do plano fecha. */
  valorDoAjuste: number;
}) {
  const [lista, setLista] = useState<PlanoItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [confirmarLimpar, setConfirmarLimpar] = useState(false);
  // Abre em "digitar": é o caminho da maioria, e o CSV fica a um clique.
  const [modo, setModo] = useState<'digitar' | 'importar'>('digitar');
  const navigate = useNavigate();

  useEffect(() => {
    let vivo = true;
    setCarregando(true);
    listarPlano(ajusteId)
      .then((r) => vivo && setLista(r))
      .catch((e) => vivo && setErro(extrairMensagemErro(e, 'Falha ao carregar o plano.')))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [ajusteId, refreshKey]);

  const recarregar = () => setRefreshKey((k) => k + 1);
  const total = lista.reduce((s, i) => s + i.valor, 0);

  return (
    <div className="space-y-4">
      {/*
        Duas formas de preencher, e cada uma resolve um caso.

        A digitação cobre o comum: o modelo de 16 seções com o mesmo valor todo
        mês. O CSV cobre o resto — valor variando mês a mês, e rubricas fora
        deste padrão. Tirar o CSV deixaria de fora quem tem plano próprio;
        deixar só o CSV é o que obrigava a montar um arquivo para digitar um
        quadro que já existe no papel.
      */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-ink-200 p-1 dark:border-ink-700">
        {(['digitar', 'importar'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setModo(m)}
            className={`focus-ring flex-1 rounded-lg px-3 py-1.5 text-sm transition-colors ${
              modo === m
                ? 'bg-brand-500 font-medium text-white'
                : 'text-ink-600 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800'
            }`}
          >
            {m === 'digitar' ? 'Digitar (modelo padrão)' : 'Importar CSV'}
          </button>
        ))}
      </div>

      {modo === 'digitar' ? (
        carregando ? (
          <div className="py-10 text-center">
            <Loader2 className="mx-auto h-5 w-5 animate-spin text-brand-500" />
          </div>
        ) : (
          /*
           * O formulário só monta **depois** de o plano chegar — e remonta
           * quando ele muda (`key`).
           *
           * Era aqui que os valores sumiam: `PlanoDigitado` semeia o estado uma
           * única vez, no `useState` inicial, e montava com `itens` ainda
           * vazio. A lista chegava depois e o formulário nunca a via, então
           * abria zerado sobre um plano que estava gravado — e a grade abaixo
           * mostrava os valores, o que fazia parecer que o formulário os
           * perdera.
           *
           * O `key` fecha a outra metade: depois de salvar, o formulário
           * reflete o que **ficou** gravado, não o que foi digitado.
           */
          <PlanoDigitado
            key={`${refreshKey}:${lista.length}`}
            ajusteId={ajusteId}
            itens={lista}
            anoSugerido={new Date().getFullYear()}
            valorDoAjuste={valorDoAjuste}
            vigenciaInicial={vigenciaInicial}
            vigenciaFinal={vigenciaFinal}
            onSalvo={recarregar}
          />
        )
      ) : (
        <ImportadorCsv
          dica="CSV com colunas: categoria; subcategoria; ano; mês; valor; descrição (opcional)."
          onImportar={(f) => importarPlano(ajusteId, f)}
          onConcluido={recarregar}
        />
      )}

      <div className="flex items-center justify-between">
        <p className="text-sm text-ink-500 dark:text-ink-400">
          {lista.length > 0 ? `${lista.length} item(ns) · total ${formatarMoeda(total)}` : 'Nenhum item importado.'}
        </p>
        {lista.length > 0 && (
          <div className="flex items-center gap-2">
            {/* O documento que vai à prefeitura para validação — no início da
                parceria e a cada aditamento. */}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(`/cadastro/ajustes/${ajusteId}/plano-aplicacao`)}
            >
              <FileText className="h-4 w-4" />
              Gerar PDF
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setConfirmarLimpar(true)}>
              <Trash2 className="h-4 w-4" />
              Limpar tudo
            </Button>
          </div>
        )}
      </div>

      {/* Sem coluna de Ações: o conteúdo vem do CSV e não é editado linha a
          linha — a única ação é "Limpar tudo", no topo. */}
      <GradeSimples
        storageKey="@SolucaoTS:grid:planoAplicacao:v1"
        colunas={COLUNAS}
        dados={lista}
        chave={(i) => i.id}
        carregando={carregando}
        erro={erro}
        vazio="Preencha o quadro acima ou importe um CSV."
        valorOrdenacao={(campo, i) => {
          if (campo === 'categoria') return i.categoria;
          if (campo === 'subcategoria') return i.subcategoria;
          if (campo === 'competencia') return i.ano * 100 + i.mes;
          if (campo === 'valor') return i.valor;
          return null;
        }}
        renderCell={(coluna, i) => {
          switch (coluna) {
            case 'categoria':
              return <span className="block truncate text-ink-700 dark:text-ink-200" title={i.categoria}>{i.categoria}</span>;
            case 'subcategoria':
              return (
                <div className="min-w-0">
                  <p className="truncate text-ink-600 dark:text-ink-300" title={i.subcategoria}>{i.subcategoria}</p>
                  {i.descricao && <p className="truncate text-xs text-ink-400" title={i.descricao}>{i.descricao}</p>}
                </div>
              );
            case 'competencia':
              return <span className="block truncate text-ink-600 dark:text-ink-300">{nomeMes(i.mes)}/{i.ano}</span>;
            case 'valor':
              return <span className="block truncate tabular-nums text-ink-700 dark:text-ink-200">{formatarMoeda(i.valor)}</span>;
            default:
              return null;
          }
        }}
      />

      <ConfirmarExclusao
        aberto={confirmarLimpar}
        rotulo="todo o plano de aplicação deste ajuste"
        onCancel={() => setConfirmarLimpar(false)}
        onConfirm={async () => {
          await limparPlano(ajusteId);
          setConfirmarLimpar(false);
          recarregar();
        }}
      />
    </div>
  );
}
