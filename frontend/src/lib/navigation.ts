import {
  LayoutDashboard,
  FolderPlus,
  PlayCircle,
  Wallet,
  ClipboardCheck,
  FileX2,
  BarChart3,
  CalendarDays,
  ShieldCheck,
  Eye,
  Settings,
  type LucideIcon,
} from 'lucide-react';

export interface NavNode {
  label: string;
  icon?: LucideIcon;
  /** Rota (apenas para folhas). Grupos não têm rota. */
  to?: string;
  children?: NavNode[];
  badge?: string;
  /**
   * Grupos que enxergam o item. Ausente = visível para todos.
   * Isto é conveniência de interface — quem barra o acesso é o backend.
   */
  grupos?: string[];
  /**
   * Recurso de permissão da tela — o mesmo id do catálogo do backend
   * (`core/permissao/Recurso.ts`). Ausente = o item não depende de permissão.
   */
  recurso?: string;
}

/** Grupos com acesso às telas administrativas. */
export const GRUPOS_ADMIN = ['Administrador', 'Suporte'];

/** Compara nomes de grupo ignorando acento e caixa. */
const normalizar = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

export function podeVer(node: NavNode, grupo: string | null): boolean {
  if (!node.grupos) return true;
  return !!grupo && node.grupos.some((g) => normalizar(g) === normalizar(grupo));
}

/** Remove os itens que o grupo não enxerga, e os ramos que ficaram vazios. */
export function filtrarPorGrupo(nodes: NavNode[], grupo: string | null): NavNode[] {
  return nodes
    .filter((n) => podeVer(n, grupo))
    .map((n) => (n.children ? { ...n, children: filtrarPorGrupo(n.children, grupo) } : n))
    .filter((n) => !n.children || n.children.length > 0);
}

/**
 * Remove do menu as telas sem acesso, e os ramos que ficaram vazios.
 *
 * `temAcesso` vem do contexto de permissões. Item sem `recurso` declarado
 * continua visível: são as telas que não passam por permissão (Dashboard,
 * Relatórios), não telas esquecidas — o gate do servidor é quem decide.
 */
export function filtrarPorPermissao(
  nodes: NavNode[],
  temAcesso: (recurso: string) => boolean,
): NavNode[] {
  return nodes
    .filter((n) => !n.recurso || temAcesso(n.recurso))
    .map((n) => (n.children ? { ...n, children: filtrarPorPermissao(n.children, temAcesso) } : n))
    .filter((n) => !n.children || n.children.length > 0);
}

export const navigation: NavNode[] = [
  { label: 'Dashboard', icon: LayoutDashboard, to: '/' },
  { label: 'Agenda de Compromissos', icon: CalendarDays, to: '/agenda', recurso: 'AGENDA' },
  {
    label: 'Cadastro',
    icon: FolderPlus,
    children: [
      { label: 'Entidades / Beneficiárias', to: '/cadastro/entidades', recurso: 'CADASTRO_ENTIDADES' },
      { label: 'Ajustes Celebrados', to: '/cadastro/ajustes', recurso: 'CADASTRO_AJUSTES' },
      { label: 'Fornecedores / Prestadores', to: '/cadastro/fornecedores', recurso: 'CADASTRO_FORNECEDORES' },
      { label: 'Contratos Firmados', to: '/cadastro/contratos', recurso: 'CADASTRO_CONTRATOS' },
      { label: 'Colaboradores', to: '/cadastro/colaboradores', recurso: 'CADASTRO_COLABORADORES' },
      { label: 'Bens Cedidos', to: '/cadastro/bens-cedidos', recurso: 'CADASTRO_BENS_CEDIDOS' },
      { label: 'Servidores Cedidos', to: '/cadastro/servidores-cedidos', recurso: 'CADASTRO_SERVIDORES_CEDIDOS' },
      {
        label: 'Financeiro',
        icon: Wallet,
        children: [
          {
            label: 'Contas Bancárias',
            to: '/cadastro/financeiro/contas-bancarias',
            /*
             * Saiu de Execução: a conta é cadastro do órgão, não lançamento —
             * e é dela que a receita e o pagamento tiram fonte e meio.
             *
             * O **recurso mantém o nome antigo** de propósito. Renomeá-lo
             * apagaria as concessões já gravadas (a matriz guarda o módulo
             * pelo nome), e todo grupo que a tivesse configurado perderia o
             * acesso em silêncio — o oposto do que uma mudança de menu deve
             * causar.
             */
            recurso: 'EXECUCAO_CONTAS',
          },
          {
            label: 'Rateio Administrativo – Custos Indiretos',
            to: '/cadastro/financeiro/rateio',
            recurso: 'CADASTRO_RATEIO',
          },
        ],
      },
    ],
  },
  {
    label: 'Execução',
    icon: PlayCircle,
    children: [
      {
        label: 'Financeiro',
        icon: Wallet,
        children: [
          { label: 'Receitas', to: '/execucao/financeiro/receitas', recurso: 'EXECUCAO_RECEITAS' },
          { label: 'Despesas', to: '/execucao/financeiro/despesas', recurso: 'EXECUCAO_DESPESAS' },
          { label: 'Pagamentos', to: '/execucao/financeiro/pagamentos', recurso: 'EXECUCAO_PAGAMENTOS' },
          {
            label: 'Transferências entre Contas',
            to: '/execucao/financeiro/transferencias',
            recurso: 'EXECUCAO_TRANSFERENCIAS',
          },
          { label: 'Guias de Recolhimento', to: '/execucao/financeiro/guias', recurso: 'EXECUCAO_GUIAS' },
          { label: 'Conciliação Bancária', to: '/execucao/financeiro/conciliacao', recurso: 'EXECUCAO_CONCILIACAO' },
        ],
      },
      { label: 'Técnico', to: '/execucao/tecnico', recurso: 'EXECUCAO_TECNICO' },
    ],
  },
  { label: 'Prestação de Contas', icon: ClipboardCheck, to: '/prestacao-contas', recurso: 'PRESTACAO_CONTAS' },
  { label: 'Declaração Negativa', icon: FileX2, to: '/declaracao-negativa', recurso: 'PRESTACAO_CONTAS' },
  { label: 'Relatórios', icon: BarChart3, to: '/relatorios', recurso: 'RELATORIOS' },
  { label: 'Fiscalização | Monitoramento', icon: ShieldCheck, to: '/fiscalizacao', recurso: 'FISCALIZACAO' },
  { label: 'Transparência', icon: Eye, to: '/transparencia', recurso: 'TRANSPARENCIA' },
  {
    label: 'Configurações',
    icon: Settings,
    children: [
      // 'Empresas' fora do menu por ora — cadastro sem uso no fluxo atual.
      // A rota /empresas segue registrada em App.tsx.
      { label: 'Órgãos Concessores', to: '/orgaos', recurso: 'CONFIG_ORGAOS' },
      { label: 'Usuários', to: '/usuarios', recurso: 'CONFIG_USUARIOS' },
      { label: 'Grupos de Usuários', to: '/grupos', recurso: 'CONFIG_GRUPOS' },
      { label: 'Auditoria', to: '/auditoria', grupos: GRUPOS_ADMIN, recurso: 'CONFIG_AUDITORIA' },
      { label: 'Histórico de Acessos', to: '/acessos', grupos: GRUPOS_ADMIN, recurso: 'CONFIG_ACESSOS' },
      { label: 'Privacidade e LGPD', to: '/privacidade', recurso: 'CONFIG_PRIVACIDADE' },
    ],
  },
];
