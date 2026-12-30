import { Suspense, lazy, type ComponentType } from 'react';
import { Navigate, Routes, Route } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AppLayout } from '@/components/layout/AppLayout';
import { ExecucaoLayout } from '@/components/layout/ExecucaoLayout';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RequerGrupo } from '@/components/auth/RequerGrupo';
import { RequerPermissao } from '@/components/auth/RequerPermissao';
import { LimiteDeCarga } from '@/components/layout/LimiteDeCarga';
import { GRUPOS_ADMIN } from '@/lib/navigation';

// Estas três são o caminho de entrada e vão no pedaço inicial, junto do
// layout: adiar o Login seria trocar a primeira tela por um spinner, e o
// Dashboard é sempre o que vem logo depois dele.
import { Login } from '@/pages/auth/Login';
import { Dashboard } from '@/pages/Dashboard';
import { Placeholder } from '@/pages/Placeholder';

/**
 * Cada tela no seu próprio pedaço, baixado quando se entra nela.
 *
 * Antes tudo vinha num arquivo só, e a tela de login esperava pelo Espelho,
 * pelos Relatórios e pela Agenda antes de aparecer — telas que a maioria dos
 * usuários não abre no dia. Conexão de órgão público não perdoa isso.
 *
 * O `lazy` do React quer um `default`, e as páginas aqui são exportações
 * nomeadas; este ajudante faz a ponte. O `import()` continua literal no código,
 * que é o que o Vite precisa enxergar para separar os pedaços — passar o
 * caminho por variável desativaria a divisão inteira, em silêncio.
 */
function pagina<M, K extends keyof M>(carregar: () => Promise<M>, nome: K) {
  return lazy(() => carregar().then((m) => ({ default: m[nome] as ComponentType })));
}

const EsqueciSenha = pagina(() => import('@/pages/auth/EsqueciSenha'), 'EsqueciSenha');
const RedefinirSenha = pagina(() => import('@/pages/auth/RedefinirSenha'), 'RedefinirSenha');
const Perfil = pagina(() => import('@/pages/Perfil'), 'Perfil');

const Ajustes = pagina(() => import('@/pages/Ajustes'), 'Ajustes');
const AjusteDetalhe = pagina(() => import('@/pages/Ajustes/AjusteDetalhe'), 'AjusteDetalhe');
const PlanoAplicacaoDocumento = pagina(
  () => import('@/pages/Ajustes/PlanoAplicacaoDocumento'),
  'PlanoAplicacaoDocumento',
);
const Entidades = pagina(() => import('@/pages/Entidades'), 'Entidades');
const EntidadeDetalhe = pagina(() => import('@/pages/Entidades/EntidadeDetalhe'), 'EntidadeDetalhe');
const Fornecedores = pagina(() => import('@/pages/Fornecedores'), 'Fornecedores');
const Colaboradores = pagina(() => import('@/pages/Colaboradores'), 'Colaboradores');
const Contratos = pagina(() => import('@/pages/Contratos'), 'Contratos');
const Rateios = pagina(() => import('@/pages/Rateios'), 'Rateios');
const BensCedidos = pagina(() => import('@/pages/BensCedidos'), 'BensCedidos');
const ServidoresCedidos = pagina(() => import('@/pages/ServidoresCedidos'), 'ServidoresCedidos');
const ContasBancarias = pagina(() => import('@/pages/ContasBancarias'), 'ContasBancarias');
const Empresas = pagina(() => import('@/pages/Empresas'), 'Empresas');

const PrestacaoContas = pagina(() => import('@/pages/PrestacaoContas'), 'PrestacaoContas');
const DeclaracaoNegativa = pagina(() => import('@/pages/DeclaracaoNegativa'), 'DeclaracaoNegativa');
const PrestacaoDetalhe = pagina(() => import('@/pages/PrestacaoContas/PrestacaoDetalhe'), 'PrestacaoDetalhe');
const Espelho = pagina(() => import('@/pages/PrestacaoContas/Espelho'), 'Espelho');
const RelacaoTransferidosPagina = pagina(
  () => import('@/pages/Documentos/RelacaoTransferidos'),
  'RelacaoTransferidosPagina',
);
const DemonstrativoIntegralPagina = pagina(
  () => import('@/pages/Documentos/Demonstrativo'),
  'DemonstrativoIntegralPagina',
);
const DemonstrativoPeriodoPagina = pagina(
  () => import('@/pages/Documentos/Demonstrativo'),
  'DemonstrativoPeriodoPagina',
);
const DespesasPeriodoPagina = pagina(
  () => import('@/pages/PrestacaoContas/DespesasPeriodo'),
  'DespesasPeriodoPagina',
);
const DocumentoOficial = lazy(() =>
  import('@/pages/Documentos').then((m) => ({ default: m.DocumentoOficial })),
);

const Despesas = pagina(() => import('@/pages/Despesas'), 'Despesas');
const ReceitasOrgao = pagina(() => import('@/pages/ReceitasOrgao'), 'ReceitasOrgao');
const PagamentosOrgao = pagina(() => import('@/pages/PagamentosOrgao'), 'PagamentosOrgao');
const Transferencias = pagina(() => import('@/pages/Transferencias'), 'Transferencias');
const GuiasRecolhimento = pagina(() => import('@/pages/GuiasRecolhimento'), 'GuiasRecolhimento');
const Conciliacao = pagina(() => import('@/pages/Conciliacao'), 'Conciliacao');
const ExecucaoTecnica = pagina(() => import('@/pages/ExecucaoTecnica'), 'ExecucaoTecnica');

const Agenda = pagina(() => import('@/pages/Agenda'), 'Agenda');
const Fiscalizacao = pagina(() => import('@/pages/Fiscalizacao'), 'Fiscalizacao');
const Relatorios = pagina(() => import('@/pages/Relatorios'), 'Relatorios');
const Transparencia = pagina(() => import('@/pages/Transparencia'), 'Transparencia');
const TransparenciaRelatorio = pagina(() => import('@/pages/Transparencia/Relatorio'), 'TransparenciaRelatorio');

const Usuarios = pagina(() => import('@/pages/Usuarios'), 'Usuarios');
const Grupos = pagina(() => import('@/pages/Grupos'), 'Grupos');
const Orgaos = pagina(() => import('@/pages/Orgaos'), 'Orgaos');
const Auditoria = pagina(() => import('@/pages/Auditoria'), 'Auditoria');
const Acessos = pagina(() => import('@/pages/Acessos'), 'Acessos');
const Privacidade = pagina(() => import('@/pages/Privacidade'), 'Privacidade');
const ProvisionarOrgao = pagina(() => import('@/pages/Suporte/ProvisionarOrgao'), 'ProvisionarOrgao');

/**
 * O que se vê enquanto o pedaço da tela chega.
 *
 * Discreto de propósito: a espera é de milissegundos numa conexão comum, e um
 * aviso grande piscando a cada navegação incomoda mais que a espera.
 */
function Carregando() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
      <span className="sr-only">Carregando…</span>
    </div>
  );
}

export default function App() {
  return (
    // Um `Suspense` só, em volta de tudo: a fronteira é a troca de tela, e é a
    // mesma para todas as rotas. Um por rota daria 35 cópias do mesmo
    // componente de espera.
    //
    // O limite vai **por fora**: quem falha é o carregamento do pedaço, e o
    // erro sobe pelo `Suspense`. Por dentro, ele nunca seria alcançado.
    <LimiteDeCarga>
    <Suspense fallback={<Carregando />}>
    <Routes>
      {/* Rotas públicas (sem layout) */}
      <Route path="/login" element={<Login />} />
      <Route path="/esqueci-senha" element={<EsqueciSenha />} />
      <Route path="/redefinir-senha" element={<RedefinirSenha />} />

      {/* Rotas protegidas (exigem sessão) */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Dashboard />} />

          {/* Meu Perfil — sem `RequerPermissao`: editar o próprio cadastro não
              é administrar usuários. Fora do menu de propósito; entra-se por
              ele pelo nome na barra superior. */}
          <Route path="/perfil" element={<Perfil />} />

          {/* Cadastro */}
          <Route
            path="/cadastro/entidades"
            element={
              <RequerPermissao recurso="CADASTRO_ENTIDADES">
                <Entidades />
              </RequerPermissao>
            }
          />
          <Route
            path="/cadastro/entidades/:id"
            element={
              <RequerPermissao recurso="CADASTRO_ENTIDADES">
                <EntidadeDetalhe />
              </RequerPermissao>
            }
          />
          <Route
            path="/privacidade"
            element={
              <RequerPermissao recurso="CONFIG_PRIVACIDADE">
                <Privacidade />
              </RequerPermissao>
            }
          />
          <Route
            path="/cadastro/ajustes"
            element={
              <RequerPermissao recurso="CADASTRO_AJUSTES">
                <Ajustes />
              </RequerPermissao>
            }
          />
          <Route
            path="/cadastro/ajustes/:id"
            element={
              <RequerPermissao recurso="CADASTRO_AJUSTES">
                <AjusteDetalhe />
              </RequerPermissao>
            }
          />
          {/* Documentos gerados para assinatura. Cada um sob a permissão da
              família a que pertence — a mesma que o servidor exige. */}
          <Route
            path="/cadastro/ajustes/:id/plano-aplicacao"
            element={
              <RequerPermissao recurso="CADASTRO_AJUSTES">
                <PlanoAplicacaoDocumento />
              </RequerPermissao>
            }
          />
          <Route
            path="/cadastro/ajustes/:id/termo-ciencia"
            element={
              <RequerPermissao recurso="CADASTRO_AJUSTES">
                <DocumentoOficial tipo="termo-ciencia" />
              </RequerPermissao>
            }
          />
          <Route
            path="/orgaos/termo-consentimento"
            element={
              <RequerPermissao recurso="CONFIG_ORGAOS">
                <DocumentoOficial tipo="termo-consentimento" />
              </RequerPermissao>
            }
          />
          <Route
            path="/cadastro/fornecedores"
            element={
              <RequerPermissao recurso="CADASTRO_FORNECEDORES">
                <Fornecedores />
              </RequerPermissao>
            }
          />
          <Route
            path="/cadastro/contratos"
            element={
              <RequerPermissao recurso="CADASTRO_CONTRATOS">
                <Contratos />
              </RequerPermissao>
            }
          />
          <Route
            path="/cadastro/financeiro/rateio"
            element={
              <RequerPermissao recurso="CADASTRO_RATEIO">
                <Rateios />
              </RequerPermissao>
            }
          />
          <Route
            path="/cadastro/colaboradores"
            element={
              <RequerPermissao recurso="CADASTRO_COLABORADORES">
                <Colaboradores />
              </RequerPermissao>
            }
          />
          <Route
            path="/cadastro/bens-cedidos"
            element={
              <RequerPermissao recurso="CADASTRO_BENS_CEDIDOS">
                <BensCedidos />
              </RequerPermissao>
            }
          />
          <Route
            path="/cadastro/servidores-cedidos"
            element={
              <RequerPermissao recurso="CADASTRO_SERVIDORES_CEDIDOS">
                <ServidoresCedidos />
              </RequerPermissao>
            }
          />

          {/* A conta é cadastro do órgão, não lançamento — ver `navigation.ts`. */}
          <Route
            path="/cadastro/financeiro/contas-bancarias"
            element={
              <RequerPermissao recurso="EXECUCAO_CONTAS">
                <ContasBancarias />
              </RequerPermissao>
            }
          />
          {/* O caminho antigo continua respondendo: é o que estiver em favoritos
              e em links já enviados, e um 404 por mudança de menu seria uma
              regressão gratuita. */}
          <Route
            path="/execucao/financeiro/contas-bancarias"
            element={<Navigate to="/cadastro/financeiro/contas-bancarias" replace />}
          />

          {/* Execução — dentro de um ajuste.
              O lançamento nascia solto e só ganhava parceria quando alguma
              prestação o apropriava, o que deixava a despesa de um ajuste
              entrar na prestação de outro. `ExecucaoLayout` é o portão. */}
          <Route element={<ExecucaoLayout />}>
            <Route
              path="/execucao/financeiro/receitas"
              element={
                <RequerPermissao recurso="EXECUCAO_RECEITAS">
                  <ReceitasOrgao />
                </RequerPermissao>
              }
            />
            <Route
              path="/execucao/financeiro/despesas"
              element={
                <RequerPermissao recurso="EXECUCAO_DESPESAS">
                  <Despesas />
                </RequerPermissao>
              }
            />
            <Route
              path="/execucao/financeiro/pagamentos"
              element={
                <RequerPermissao recurso="EXECUCAO_PAGAMENTOS">
                  <PagamentosOrgao />
                </RequerPermissao>
              }
            />
            <Route
              path="/execucao/financeiro/transferencias"
              element={
                <RequerPermissao recurso="EXECUCAO_TRANSFERENCIAS">
                  <Transferencias />
                </RequerPermissao>
              }
            />
            <Route
              path="/execucao/financeiro/conciliacao"
              element={
                <RequerPermissao recurso="EXECUCAO_CONCILIACAO">
                  <Conciliacao />
                </RequerPermissao>
              }
            />
            {/* Técnico entra no portão: a meta é de uma parceria, e o
                realizado lançado no ajuste errado é indistinguível do certo. */}
            <Route
              path="/execucao/tecnico"
              element={
                <RequerPermissao recurso="EXECUCAO_TECNICO">
                  <ExecucaoTecnica />
                </RequerPermissao>
              }
            />
          </Route>
          {/* Guias fica de fora do portão: a guia é **do órgão** — um DARF de
              IRRF de maio recolhe retenções de várias notas e de vários
              ajustes, e sua identidade é `órgão + tipo + competência`.
              Recortá-la por parceria criaria uma guia que não existe. */}
          <Route
            path="/execucao/financeiro/guias"
            element={
              <RequerPermissao recurso="EXECUCAO_GUIAS">
                <GuiasRecolhimento />
              </RequerPermissao>
            }
          />

          {/* Demais */}
          <Route
            path="/prestacao-contas"
            element={
              <RequerPermissao recurso="PRESTACAO_CONTAS">
                <PrestacaoContas />
              </RequerPermissao>
            }
          />
          <Route
            path="/prestacao-contas/:id"
            element={
              <RequerPermissao recurso="PRESTACAO_CONTAS">
                <PrestacaoDetalhe />
              </RequerPermissao>
            }
          />
          {/* Caminho fixo: o roteador o prefere a `/:id`, então "relacao-transferidos" nunca é lido como id de prestação. */}
          <Route
            path="/prestacao-contas/relacao-transferidos"
            element={
              <RequerPermissao recurso="PRESTACAO_CONTAS">
                <RelacaoTransferidosPagina />
              </RequerPermissao>
            }
          />
          <Route
            path="/prestacao-contas/periodos/:id/demonstrativo"
            element={
              <RequerPermissao recurso="PRESTACAO_CONTAS">
                <DemonstrativoPeriodoPagina />
              </RequerPermissao>
            }
          />
          <Route
            path="/prestacao-contas/periodos/:id/despesas"
            element={
              <RequerPermissao recurso="PRESTACAO_CONTAS">
                <DespesasPeriodoPagina />
              </RequerPermissao>
            }
          />
          <Route
            path="/prestacao-contas/:id/demonstrativo"
            element={
              <RequerPermissao recurso="PRESTACAO_CONTAS">
                <DemonstrativoIntegralPagina />
              </RequerPermissao>
            }
          />
          <Route
            path="/prestacao-contas/:id/espelho"
            element={
              <RequerPermissao recurso="PRESTACAO_CONTAS">
                <Espelho />
              </RequerPermissao>
            }
          />
          <Route
            path="/declaracao-negativa"
            element={
              <RequerPermissao recurso="PRESTACAO_CONTAS">
                <DeclaracaoNegativa />
              </RequerPermissao>
            }
          />
          <Route
            path="/relatorios"
            element={
              <RequerPermissao recurso="RELATORIOS">
                <Relatorios />
              </RequerPermissao>
            }
          />
          <Route
            path="/agenda"
            element={
              <RequerPermissao recurso="AGENDA">
                <Agenda />
              </RequerPermissao>
            }
          />
          <Route
            path="/fiscalizacao"
            element={
              <RequerPermissao recurso="FISCALIZACAO">
                <Fiscalizacao />
              </RequerPermissao>
            }
          />
          <Route
            path="/transparencia"
            element={
              <RequerPermissao recurso="TRANSPARENCIA">
                <Transparencia />
              </RequerPermissao>
            }
          />
          <Route
            path="/transparencia/relatorio"
            element={
              <RequerPermissao recurso="TRANSPARENCIA">
                <TransparenciaRelatorio />
              </RequerPermissao>
            }
          />

          {/* Configurações */}
          <Route
            path="/empresas"
            element={
              <RequerPermissao recurso="CADASTRO_EMPRESAS">
                <Empresas />
              </RequerPermissao>
            }
          />
          <Route
            path="/orgaos"
            element={
              <RequerPermissao recurso="CONFIG_ORGAOS">
                <Orgaos />
              </RequerPermissao>
            }
          />
          <Route
            path="/usuarios"
            element={
              <RequerPermissao recurso="CONFIG_USUARIOS">
                <Usuarios />
              </RequerPermissao>
            }
          />
          <Route
            path="/grupos"
            element={
              <RequerPermissao recurso="CONFIG_GRUPOS">
                <Grupos />
              </RequerPermissao>
            }
          />
          <Route
            path="/auditoria"
            element={
              <RequerGrupo grupos={GRUPOS_ADMIN}>
                <RequerPermissao recurso="CONFIG_AUDITORIA">
                  <Auditoria />
                </RequerPermissao>
              </RequerGrupo>
            }
          />
          {/* Histórico de logons. As três camadas da auditoria valem igual
              aqui: o gate da rota no servidor é o único que protege de fato,
              o menu some e a URL digitada à mão não abre a tela. */}
          <Route
            path="/acessos"
            element={
              <RequerGrupo grupos={GRUPOS_ADMIN}>
                <RequerPermissao recurso="CONFIG_ACESSOS">
                  <Acessos />
                </RequerPermissao>
              </RequerGrupo>
            }
          />

          {/* Suporte — a própria tela confere a marca; o servidor responde 404
              a quem não a tem, então não há recurso de permissão a exigir. */}
          <Route path="/suporte/provisionar" element={<ProvisionarOrgao />} />

          <Route path="*" element={<Placeholder title="Página não encontrada" />} />
        </Route>
      </Route>
    </Routes>
    </Suspense>
    </LimiteDeCarga>
  );
}
