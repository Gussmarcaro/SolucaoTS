import { Router } from 'express';
import { UsuarioController } from '@/presentation/controllers/UsuarioController';
import { usuarioRoutes } from './usuario.routes';
import { empresaRoutes } from './empresa.routes';
import { entidadeRoutes } from './entidade.routes';
import { fornecedorRoutes } from './fornecedor.routes';
import { colaboradorRoutes } from './colaborador.routes';
import { contratoRoutes } from './contrato.routes';
import { bemCedidoRoutes } from './bemCedido.routes';
import { servidorCedidoRoutes } from './servidorCedido.routes';
import { ajusteRoutes } from './ajuste.routes';
import { prestacaoRoutes } from './prestacao.routes';
import { declaracaoNegativaRoutes } from './declaracaoNegativa.routes';
import { tarefaRoutes } from './tarefa.routes';
import { compromissoRoutes } from './compromisso.routes';
import { rateioRoutes } from './rateio.routes';
import { grupoRoutes } from './grupo.routes';
import { clienteRoutes } from './cliente.routes';
import { dominioRoutes } from './dominio.routes';
import { authRoutes } from './auth.routes';
import { auditoriaRoutes } from './auditoria.routes';
import { acessoRoutes } from './acesso.routes';
import { DashboardController } from '@/presentation/controllers/DashboardController';
import { BuscaController } from '@/presentation/controllers/BuscaController';
import { LgpdController } from '@/presentation/controllers/LgpdController';
import { AssistenteController } from '@/presentation/controllers/AssistenteController';
import { AlertaController } from '@/presentation/controllers/AlertaController';
import { AutoriaController } from '@/presentation/controllers/AutoriaController';
import { TransparenciaController } from '@/presentation/controllers/TransparenciaController';
import { SuporteController } from '@/presentation/controllers/SuporteController';
import { RelatorioController } from '@/presentation/controllers/RelatorioController';
import { PermissaoController } from '@/presentation/controllers/PermissaoController';
import { PerfilController } from '@/presentation/controllers/PerfilController';
import { AnexoController } from '@/presentation/controllers/AnexoController';
import { DespesaController } from '@/presentation/controllers/DespesaController';
import { ReceitaOrgaoController } from '@/presentation/controllers/ReceitaOrgaoController';
import { PagamentoOrgaoController } from '@/presentation/controllers/PagamentoOrgaoController';
import { GuiaRecolhimentoController } from '@/presentation/controllers/GuiaRecolhimentoController';
import { ConciliacaoController } from '@/presentation/controllers/ConciliacaoController';
import { TransferenciaController } from '@/presentation/controllers/TransferenciaController';
import { ExecucaoTecnicaController } from '@/presentation/controllers/ExecucaoTecnicaController';
import { ContaBancariaController } from '@/presentation/controllers/ContaBancariaController';
import { NotaRapidaController } from '@/presentation/controllers/NotaRapidaController';
import { PeriodoPrestacaoController } from '@/presentation/controllers/PeriodoPrestacaoController';
import { uploadAnexo, uploadFoto, uploadOfx } from '@/infrastructure/upload/upload';
import { autenticar } from '@/presentation/middlewares/autenticar';
import { exigirGrupo } from '@/presentation/middlewares/exigirGrupo';
import { exigirPermissao } from '@/presentation/middlewares/exigirPermissao';

const routes = Router();

// --- Públicas ---
routes.get('/health', (_req, res) => res.json({ status: 'ok' }));
routes.use('/auth', authRoutes);

// Daqui para baixo tudo exige JWT. O middleware também abre o contexto da
// requisição, de onde saem a autoria dos registros e a trilha de auditoria.
routes.use(autenticar);

/*
 * Daqui para baixo, cada família de rotas passa por `exigirPermissao`. A ação
 * exigida sai do método HTTP — GET consulta, DELETE exclui, o resto grava.
 *
 * Recurso não declarado significa **bloqueado**: uma rota nova sem permissão
 * não responde a ninguém, em vez de responder a todos. `verificar:permissoes`
 * reprova o que ficar de fora, para o erro aparecer no desenvolvimento e não
 * como acesso indevido em produção.
 */
/*
 * A foto do usuário, **antes** do gate de `/usuarios` — e de propósito.
 *
 * O avatar aparece na barra superior, na lista de participantes da agenda e na
 * grade de usuários. Se a leitura ficasse sob `CONFIG_USUARIOS`, só quem
 * administra usuários veria rosto algum: todo mundo mais receberia um 403 por
 * imagem, em toda tela.
 *
 * Liberar a leitura não abre nada: `Usuario` é raiz de tenant, então a busca
 * já sai recortada pelo órgão de quem pergunta, e um id de outro cliente
 * simplesmente não existe. O que se vê é o rosto de um colega — que o sistema
 * já mostra pelo nome em dezenas de lugares.
 *
 * Gravar e apagar continuam sob o gate, dentro de `usuarioRoutes`.
 */
const usuarios = new UsuarioController();
routes.get('/usuarios/:id/foto', (req, res, next) => usuarios.baixarFoto(req, res, next));

routes.use('/usuarios', exigirPermissao('CONFIG_USUARIOS'), usuarioRoutes);
routes.use('/empresas', exigirPermissao('CADASTRO_EMPRESAS'), empresaRoutes);
routes.use('/entidades', exigirPermissao('CADASTRO_ENTIDADES'), entidadeRoutes);
routes.use('/fornecedores', exigirPermissao('CADASTRO_FORNECEDORES'), fornecedorRoutes);
routes.use('/colaboradores', exigirPermissao('CADASTRO_COLABORADORES'), colaboradorRoutes);
routes.use('/contratos', exigirPermissao('CADASTRO_CONTRATOS'), contratoRoutes);
routes.use('/bens-cedidos', exigirPermissao('CADASTRO_BENS_CEDIDOS'), bemCedidoRoutes);
routes.use('/servidores-cedidos', exigirPermissao('CADASTRO_SERVIDORES_CEDIDOS'), servidorCedidoRoutes);
routes.use('/ajustes', exigirPermissao('CADASTRO_AJUSTES'), ajusteRoutes);
routes.use('/prestacoes', exigirPermissao('PRESTACAO_CONTAS'), prestacaoRoutes);
// Declaração Negativa: obrigação do órgão perante o Audesp, como a prestação.
routes.use('/declaracao-negativa', exigirPermissao('PRESTACAO_CONTAS'), declaracaoNegativaRoutes);
routes.use('/tarefas', exigirPermissao('FISCALIZACAO'), tarefaRoutes);
// Excluir compromisso entra pela faixa de **Edição**, não Total: quem decide é
// a propriedade do registro, e isso a matriz não enxerga da rota. O caso de uso
// confere o `criadoPor` — o criador apaga o que é seu com qualquer faixa, e
// alcançar o compromisso dos outros continua exigindo Total (`administraAgenda`).
routes.use('/compromissos', exigirPermissao('AGENDA', { DELETE: 'UPDATE' }), compromissoRoutes);
routes.use('/rateios', exigirPermissao('CADASTRO_RATEIO'), rateioRoutes);

/*
 * Despesas — os documentos fiscais do órgão (Execução → Financeiro).
 *
 * Recurso próprio, e não o da prestação: quem lança nota fiscal no dia a dia
 * não precisa poder transmitir ao Tribunal, e são funções que costumam ser de
 * pessoas diferentes. A mesma nota depois aparece na prestação, sob
 * PRESTACAO_CONTAS.
 */
const anexos = new AnexoController();
const despesas = new DespesaController();
routes.get('/despesas', exigirPermissao('EXECUCAO_DESPESAS'), (req, res, next) => despesas.listar(req, res, next));
// As rubricas dos planos do orgao — alimentam o campo Item da Proposta.
routes.get('/despesas/rubricas', exigirPermissao('EXECUCAO_DESPESAS'), (req, res, next) => despesas.rubricas(req, res, next));
routes.post('/despesas', exigirPermissao('EXECUCAO_DESPESAS'), (req, res, next) => despesas.criar(req, res, next));
routes.put('/despesas/:id', exigirPermissao('EXECUCAO_DESPESAS'), (req, res, next) => despesas.atualizar(req, res, next));
routes.delete('/despesas/:id', exigirPermissao('EXECUCAO_DESPESAS'), (req, res, next) => despesas.excluir(req, res, next));

// Anexos da despesa: nota, recibo e documentos auxiliares. Toda rota passa
// pelo dono antes de tocar no arquivo — ver AnexoController.
routes.get('/despesas/:id/anexos', exigirPermissao('EXECUCAO_DESPESAS'), (req, res, next) => anexos.listar('DESPESA', req, res, next));
routes.post('/despesas/:id/anexos', exigirPermissao('EXECUCAO_DESPESAS'), uploadAnexo, (req, res, next) => anexos.enviar('DESPESA', req, res, next));
routes.get('/despesas/:id/anexos/:anexoId', exigirPermissao('EXECUCAO_DESPESAS'), (req, res, next) => anexos.baixar('DESPESA', req, res, next));
routes.delete('/despesas/:id/anexos/:anexoId', exigirPermissao('EXECUCAO_DESPESAS'), (req, res, next) => anexos.excluir('DESPESA', req, res, next));

// Comprovante do pagamento.
routes.get('/pagamentos/:id/anexos', exigirPermissao('EXECUCAO_PAGAMENTOS'), (req, res, next) => anexos.listar('PAGAMENTO', req, res, next));
routes.post('/pagamentos/:id/anexos', exigirPermissao('EXECUCAO_PAGAMENTOS'), uploadAnexo, (req, res, next) => anexos.enviar('PAGAMENTO', req, res, next));
routes.get('/pagamentos/:id/anexos/:anexoId', exigirPermissao('EXECUCAO_PAGAMENTOS'), (req, res, next) => anexos.baixar('PAGAMENTO', req, res, next));
routes.delete('/pagamentos/:id/anexos/:anexoId', exigirPermissao('EXECUCAO_PAGAMENTOS'), (req, res, next) => anexos.excluir('PAGAMENTO', req, res, next));

// O contrato assinado. O roteador de `/contratos` não tem rota em
// `/:id/anexos` e deixa a requisição passar até aqui.
routes.get('/contratos/:id/anexos', exigirPermissao('CADASTRO_CONTRATOS'), (req, res, next) => anexos.listar('CONTRATO', req, res, next));
routes.post('/contratos/:id/anexos', exigirPermissao('CADASTRO_CONTRATOS'), uploadAnexo, (req, res, next) => anexos.enviar('CONTRATO', req, res, next));
routes.get('/contratos/:id/anexos/:anexoId', exigirPermissao('CADASTRO_CONTRATOS'), (req, res, next) => anexos.baixar('CONTRATO', req, res, next));
routes.delete('/contratos/:id/anexos/:anexoId', exigirPermissao('CADASTRO_CONTRATOS'), (req, res, next) => anexos.excluir('CONTRATO', req, res, next));

// Contas bancárias do órgão — o cadastro de onde o Ajuste escolhe e onde a
// conciliação reconhece o extrato.
const contas = new ContaBancariaController();
routes.get('/contas-bancarias', exigirPermissao('EXECUCAO_CONTAS'), (req, res, next) => contas.listar(req, res, next));
routes.post('/contas-bancarias', exigirPermissao('EXECUCAO_CONTAS'), (req, res, next) => contas.criar(req, res, next));
routes.put('/contas-bancarias/:id', exigirPermissao('EXECUCAO_CONTAS'), (req, res, next) => contas.atualizar(req, res, next));
routes.patch('/contas-bancarias/:id/status', exigirPermissao('EXECUCAO_CONTAS'), (req, res, next) => contas.definirAtivo(req, res, next));
routes.delete('/contas-bancarias/:id', exigirPermissao('EXECUCAO_CONTAS'), (req, res, next) => contas.excluir(req, res, next));

// Receitas e Pagamentos do órgão, pelo mesmo desenho das Despesas: recurso
// próprio, porque lançar movimento financeiro no dia a dia e transmitir a
// prestação ao Tribunal costumam ser funções de pessoas diferentes.
const receitasOrgao = new ReceitaOrgaoController();
routes.get('/receitas', exigirPermissao('EXECUCAO_RECEITAS'), (req, res, next) => receitasOrgao.listar(req, res, next));
routes.post('/receitas', exigirPermissao('EXECUCAO_RECEITAS'), (req, res, next) => receitasOrgao.criar(req, res, next));
routes.put('/receitas/:id', exigirPermissao('EXECUCAO_RECEITAS'), (req, res, next) => receitasOrgao.atualizar(req, res, next));
routes.delete('/receitas/:id', exigirPermissao('EXECUCAO_RECEITAS'), (req, res, next) => receitasOrgao.excluir(req, res, next));

const pagamentosOrgao = new PagamentoOrgaoController();
routes.get('/pagamentos', exigirPermissao('EXECUCAO_PAGAMENTOS'), (req, res, next) => pagamentosOrgao.listar(req, res, next));
routes.post('/pagamentos', exigirPermissao('EXECUCAO_PAGAMENTOS'), (req, res, next) => pagamentosOrgao.criar(req, res, next));
// Pagamento de nota rateada: o quadro divide, e os lancamentos nascem juntos.
routes.post('/pagamentos/ratear', exigirPermissao('EXECUCAO_PAGAMENTOS'), (req, res, next) => pagamentosOrgao.ratear(req, res, next));
routes.put('/pagamentos/:id', exigirPermissao('EXECUCAO_PAGAMENTOS'), (req, res, next) => pagamentosOrgao.atualizar(req, res, next));
routes.delete('/pagamentos/:id', exigirPermissao('EXECUCAO_PAGAMENTOS'), (req, res, next) => pagamentosOrgao.excluir(req, res, next));

// Transferências entre contas da mesma parceria — a aplicação automática (BB
// Rende Fácil), o resgate, a transferência entre contas da mesma fonte. Não é
// receita nem despesa: recurso próprio, como os outros lançamentos.
// Períodos da prestação de contas ao concedente (mês a mês): RP e despesas do período.
const periodos = new PeriodoPrestacaoController();
routes.get('/periodos-prestacao', exigirPermissao('PRESTACAO_CONTAS'), (req, res, next) => periodos.listar(req, res, next));
routes.post('/periodos-prestacao', exigirPermissao('PRESTACAO_CONTAS'), (req, res, next) => periodos.criar(req, res, next));
routes.put('/periodos-prestacao/:id', exigirPermissao('PRESTACAO_CONTAS'), (req, res, next) => periodos.atualizar(req, res, next));
routes.post('/periodos-prestacao/:id/fechar', exigirPermissao('PRESTACAO_CONTAS'), (req, res, next) => periodos.fechar(req, res, next));
routes.post('/periodos-prestacao/:id/reabrir', exigirPermissao('PRESTACAO_CONTAS'), (req, res, next) => periodos.reabrir(req, res, next));
routes.delete('/periodos-prestacao/:id', exigirPermissao('PRESTACAO_CONTAS'), (req, res, next) => periodos.excluir(req, res, next));
routes.get('/periodos-prestacao/:id/demonstrativo', exigirPermissao('PRESTACAO_CONTAS'), (req, res, next) => periodos.demonstrativo(req, res, next));
routes.get('/periodos-prestacao/:id/despesas', exigirPermissao('PRESTACAO_CONTAS'), (req, res, next) => periodos.despesas(req, res, next));

const transferencias = new TransferenciaController();
routes.get('/transferencias', exigirPermissao('EXECUCAO_TRANSFERENCIAS'), (req, res, next) => transferencias.listar(req, res, next));
routes.get('/transferencias/contas', exigirPermissao('EXECUCAO_TRANSFERENCIAS'), (req, res, next) => transferencias.contas(req, res, next));
routes.post('/transferencias', exigirPermissao('EXECUCAO_TRANSFERENCIAS'), (req, res, next) => transferencias.criar(req, res, next));
routes.put('/transferencias/:id', exigirPermissao('EXECUCAO_TRANSFERENCIAS'), (req, res, next) => transferencias.atualizar(req, res, next));
routes.delete('/transferencias/:id', exigirPermissao('EXECUCAO_TRANSFERENCIAS'), (req, res, next) => transferencias.excluir(req, res, next));

// Guias de recolhimento das retenções. Recurso próprio: recolher tributo é
// tarefa de quem cuida do fiscal, não necessariamente de quem lança nota.
const guias = new GuiaRecolhimentoController();
routes.get('/guias-recolhimento', exigirPermissao('EXECUCAO_GUIAS'), (req, res, next) => guias.apurar(req, res, next));
routes.post('/guias-recolhimento', exigirPermissao('EXECUCAO_GUIAS'), (req, res, next) => guias.criar(req, res, next));
routes.put('/guias-recolhimento/:id', exigirPermissao('EXECUCAO_GUIAS'), (req, res, next) => guias.atualizar(req, res, next));
routes.delete('/guias-recolhimento/:id', exigirPermissao('EXECUCAO_GUIAS'), (req, res, next) => guias.excluir(req, res, next));

// Conciliação bancária. É a única tela que compara o lançado com o que de fato
// aconteceu na conta — por isso recurso próprio: quem confere o extrato não é
// necessariamente quem lança.
const conciliacao = new ConciliacaoController();
routes.get('/conciliacao', exigirPermissao('EXECUCAO_CONCILIACAO'), (req, res, next) => conciliacao.listar(req, res, next));
routes.get('/conciliacao/pendentes', exigirPermissao('EXECUCAO_CONCILIACAO'), (req, res, next) => conciliacao.pendentes(req, res, next));
routes.get('/conciliacao/contas', exigirPermissao('EXECUCAO_CONCILIACAO'), (req, res, next) => conciliacao.contasDoExtrato(req, res, next));
routes.post('/conciliacao/importar', exigirPermissao('EXECUCAO_CONCILIACAO'), uploadOfx, (req, res, next) => conciliacao.importar(req, res, next));
routes.put('/conciliacao/:id', exigirPermissao('EXECUCAO_CONCILIACAO'), (req, res, next) => conciliacao.conciliar(req, res, next));
// Conciliação N:N: a coluna do sistema, criar e desfazer pares, e confirmar
// de uma vez as sugestões. Desfazer entra pela faixa de Edição, como o
// "Desfazer" de antes (que era um PUT): exigir Total para corrigir o próprio
// par trocaria um clique por um pedido ao administrador.
routes.get('/conciliacao/lancamentos', exigirPermissao('EXECUCAO_CONCILIACAO'), (req, res, next) => conciliacao.lancamentos(req, res, next));
routes.post('/conciliacao/grupos', exigirPermissao('EXECUCAO_CONCILIACAO'), (req, res, next) => conciliacao.criarGrupo(req, res, next));
routes.delete('/conciliacao/grupos/:id', exigirPermissao('EXECUCAO_CONCILIACAO', { DELETE: 'UPDATE' }), (req, res, next) => conciliacao.desfazerGrupo(req, res, next));
// A transferência nasce aqui e já conciliada. Entra pelo recurso da
// Conciliação: é o atalho de quem confere o extrato, e cria só o que a linha
// do banco já testemunhou — não abre a aba de Transferências para quem não a tem.
routes.post('/conciliacao/transferencias', exigirPermissao('EXECUCAO_CONCILIACAO'), (req, res, next) => conciliacao.lancarTransferencias(req, res, next));
routes.post('/conciliacao/sugeridas', exigirPermissao('EXECUCAO_CONCILIACAO'), (req, res, next) => conciliacao.conciliarSugeridas(req, res, next));
/*
 * Execução → Técnico: o realizado das metas, lançado ao longo do ano.
 *
 * **Recurso próprio, e não `PRESTACAO_CONTAS`**, embora grave nas linhas do
 * bloco §19: quem apura o atendimento é a equipe técnica da parceria, e dar a
 * ela a permissão da prestação seria dar junto o poder de transmitir ao
 * Tribunal. É a mesma razão por que a despesa tem recurso separado da
 * prestação que a apropria.
 */
const execucaoTecnica = new ExecucaoTecnicaController();
routes.get('/execucao/tecnico', exigirPermissao('EXECUCAO_TECNICO'), (req, res, next) => execucaoTecnica.painel(req, res, next));
routes.put('/execucao/tecnico', exigirPermissao('EXECUCAO_TECNICO'), (req, res, next) => execucaoTecnica.registrar(req, res, next));
routes.delete('/execucao/tecnico/:id', exigirPermissao('EXECUCAO_TECNICO'), (req, res, next) => execucaoTecnica.remover(req, res, next));

routes.use('/grupos', exigirPermissao('CONFIG_GRUPOS'), grupoRoutes);
routes.use('/orgaos', exigirPermissao('CONFIG_ORGAOS'), clienteRoutes);
routes.use('/auditoria', exigirPermissao('CONFIG_AUDITORIA'), auditoriaRoutes);

/*
 * Contagem dos cadastros para o rodapé do Dashboard — **uma** requisição no
 * lugar das doze que a tela fazia.
 *
 * Fora do `exigirPermissao` porque ela atravessa seis recursos: cada cadastro
 * é recortado individualmente **dentro** do caso de uso, pela permissão do
 * próprio recurso. Um gate único aqui só saberia responder "tudo ou nada".
 */
const dashboard = new DashboardController();
routes.get('/dashboard/contagens', (req, res, next) => dashboard.contagens(req, res, next));
// O trabalho acumulado dos atalhos — mesma razão de ficar fora do gate: cruza
// quatro recursos, e cada contagem é recortada pela própria permissão.
routes.get('/dashboard/pendencias', (req, res, next) => dashboard.pendencias(req, res, next));
// Manchetes do site do TCESP: conteúdo público, igual para todo órgão.
routes.get('/dashboard/noticias', (req, res, next) => dashboard.noticias(req, res, next));
// Histórico de logons. Irmão da auditoria: a trilha responde "quem alterou o
// quê"; este responde "quem entrou, quando e até quando ficou".
routes.use('/acessos', exigirPermissao('CONFIG_ACESSOS'), acessoRoutes);

// Tabelas de domínio (CBO, classificação econômica): catálogo oficial só de
// leitura, que todo formulário consulta. Barrar aqui quebraria o preenchimento
// de quem tem acesso legítimo à tela, sem proteger nada — o conteúdo é público.
routes.use('/dominios', dominioRoutes);

// Matriz de permissões. Fica sob o mesmo recurso da tela de grupos: quem
// administra grupos administra o que eles podem fazer.
const permissoes = new PermissaoController();
routes.get('/permissoes/recursos', exigirPermissao('CONFIG_GRUPOS'), (req, res, next) =>
  permissoes.recursos(req, res, next),
);
routes.get('/permissoes/:grupoId', exigirPermissao('CONFIG_GRUPOS'), (req, res, next) =>
  permissoes.doGrupo(req, res, next),
);
routes.put('/permissoes/:grupoId', exigirPermissao('CONFIG_GRUPOS'), (req, res, next) =>
  permissoes.salvar(req, res, next),
);

/*
 * Meu Perfil — o usuário lendo e editando o próprio cadastro.
 *
 * Sem `exigirPermissao` de propósito, e a exceção se justifica: a matriz
 * autoriza operar **o cadastro de usuários**, que é outra coisa. Exigir
 * `CONFIG_USUARIOS` aqui obrigaria a dar a todo mundo o poder de editar todo
 * mundo só para que cada um pudesse trocar a própria senha.
 *
 * O que garante o recorte é o controller: o id sai do token, nunca da entrada,
 * e o caso de uso preserva grupo, órgão e situação do registro atual.
 */
const perfil = new PerfilController();
routes.get('/perfil', (req, res, next) => perfil.meu(req, res, next));
routes.put('/perfil', (req, res, next) => perfil.atualizar(req, res, next));

// A própria foto — mesmo raciocínio do cadastro acima: trocar o próprio rosto
// não é administrar usuários. O id sai do token, nunca da entrada, então
// ninguém alcança a foto de outra pessoa por aqui.
routes.post('/perfil/foto', uploadFoto, (req, res, next) => perfil.enviarFoto(req, res, next));
routes.delete('/perfil/foto', (req, res, next) => perfil.removerFoto(req, res, next));

/*
 * Bloco de notas da barra superior — anotações **da própria pessoa**.
 *
 * Sem `exigirPermissao`, pela mesma razão do Meu Perfil: a matriz autoriza
 * operar cadastros do órgão, e isto não é cadastro de ninguém. O dono sai do
 * token, e a nota de outro usuário não existe para quem pergunta.
 */
const notas = new NotaRapidaController();
routes.get('/notas', (req, res, next) => notas.listar(req, res, next));
// O contador do botão: carrega com toda tela, então devolve só o número.
routes.get('/notas/contagem', (req, res, next) => notas.contar(req, res, next));
routes.post('/notas', (req, res, next) => notas.criar(req, res, next));
routes.put('/notas/:id', (req, res, next) => notas.atualizar(req, res, next));
routes.delete('/notas/:id', (req, res, next) => notas.excluir(req, res, next));

// O que o usuário logado pode fazer — alimenta o menu e os botões da interface.
routes.get('/permissoes/eu/resumo', (req, res, next) => permissoes.minhas(req, res, next));

// Busca global da barra superior — percorre todos os cadastros de uma vez.
const busca = new BuscaController();
routes.get('/busca', (req, res, next) => busca.buscar(req, res, next));

// Quem incluiu o registro — uma rota para todos os cadastros que têm o campo.
const autoria = new AutoriaController();
routes.get('/autoria/:entidade/:id', (req, res, next) => autoria.consultar(req, res, next));

// Transparência — relação de parcerias para publicação (Lei 13.019, art. 10).
const transparencia = new TransparenciaController();
routes.get('/transparencia', exigirPermissao('TRANSPARENCIA'), (req, res, next) =>
  transparencia.listar(req, res, next),
);

/*
 * Suporte — equipe do fornecedor. As únicas rotas que operam fora de um órgão:
 * provisionar um cliente novo e escolher qual atender.
 *
 * Sem `exigirPermissao` de propósito: a matriz é por órgão, e estas rotas
 * existem justamente antes de haver um. Quem autoriza é a marca
 * `Usuario.suporte`, conferida no caso de uso — que responde **404** a quem
 * não a tem, para não confirmar a existência de uma administração global.
 */
const suporte = new SuporteController();
routes.get('/suporte/orgaos', (req, res, next) => suporte.orgaos(req, res, next));
routes.post('/suporte/atender', (req, res, next) => suporte.atender(req, res, next));
routes.post('/suporte/provisionar', (req, res, next) => suporte.provisionar(req, res, next));

// Relatórios gerenciais — para dentro do órgão, não para o TCESP.
const relatorios = new RelatorioController();
routes.get('/relatorios/execucao', exigirPermissao('RELATORIOS'), (req, res, next) =>
  relatorios.execucao(req, res, next),
);
routes.get('/relatorios/repasses', exigirPermissao('RELATORIOS'), (req, res, next) =>
  relatorios.repasses(req, res, next),
);
routes.get('/relatorios/situacao', exigirPermissao('RELATORIOS'), (req, res, next) =>
  relatorios.situacao(req, res, next),
);
// Concentração de fornecedores: para quem a entidade compra. Mesmo recurso —
// é leitura gerencial do mesmo conjunto de dados.
routes.get('/relatorios/despesas', exigirPermissao('RELATORIOS'), (req, res, next) =>
  relatorios.despesas(req, res, next),
);
routes.get('/relatorios/fornecedores', exigirPermissao('RELATORIOS'), (req, res, next) =>
  relatorios.fornecedores(req, res, next),
);
// Contas a pagar: as notas pelo vencimento — o que pagar esta semana, no mês.
routes.get('/relatorios/contas-a-pagar', exigirPermissao('RELATORIOS'), (req, res, next) =>
  relatorios.contasAPagar(req, res, next),
);

// Alertas do sino — prazos legais e pendências, calculados a cada consulta.
const alertas = new AlertaController();
routes.get('/alertas', (req, res, next) => alertas.listar(req, res, next));

// Assistente da Fase V — responde a partir da documentação embarcada.
const assistente = new AssistenteController();
routes.get('/assistente/status', (req, res) => assistente.status(req, res));
routes.post('/assistente', (req, res, next) => assistente.responder(req, res, next));

// LGPD — registro das operações de tratamento (art. 37). Aberta a qualquer
// usuário autenticado: cada um gera o registro do próprio acesso.
const lgpd = new LgpdController();
routes.post('/lgpd/acesso-dados', (req, res, next) => lgpd.acessoDados(req, res, next));
// O relatório do titular cruza todos os cadastros de uma vez — fica restrito a
// quem administra, como a trilha de auditoria.
// Duas travas em série, de propósito: a permissão dá o controle fino ao
// administrador, e o grupo é o piso que a matriz não consegue baixar.
routes.get(
  '/lgpd/titular',
  exigirGrupo('Administrador', 'Suporte'),
  exigirPermissao('CONFIG_PRIVACIDADE'),
  (req, res, next) => lgpd.titular(req, res, next),
);

export { routes };
