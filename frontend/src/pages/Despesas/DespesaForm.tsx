import { useAjusteExecucao } from '@/contexts/AjusteExecucaoContext';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { SelectDominio } from '@/components/ui/SelectDominio';
import { Combobox, type OpcaoCombo } from '@/components/ui/Combobox';
import { enterComoTab } from '@/lib/enterComoTab';
import { CATEGORIA_DESPESA, ESTADO_EMISSOR } from '@/lib/dominiosFaseV';
import { apenasDigitos, dataBr, formatarMoeda, mascaraCpfCnpj, mascaraMoeda, moedaParaNumero, numeroParaMascaraMoeda } from '@/lib/masks';
import { listarFornecedores } from '@/services/fornecedores.service';
import { listarContratos } from '@/services/contratos.service';
import { listarRateios } from '@/services/rateios.service';
import { despesasApi } from '@/services/despesas.service';
import { extrairMensagemErro } from '@/services/http';
import { ratearValor, vigentesEm } from '@/types/rateio';
import type { Fornecedor } from '@/types/fornecedor';
import type { Contrato } from '@/types/contrato';
import { QuadroRetencoes, somaRetencoes, type LinhaRetencao } from './QuadroRetencoes';
import { Anexos, enviarPendentes, type AnexoPendente } from '@/components/ui/Anexos';
import { Modal } from '@/components/ui/Modal';
import { FornecedorForm } from '@/pages/Fornecedores/FornecedorForm';
import { contasApi } from '@/services/contasBancarias.service';
import type { RubricaDoPlano } from '@/services/despesas.service';
import { pagamentosOrgaoApi } from '@/services/pagamentosOrgao.service';
import { BANCO } from '@/lib/dominiosFaseV';
import type { ContaBancaria } from '@/types/contaBancaria';
import { QuadroDivisao } from '@/components/rateio/QuadroDivisao';
import type { Rateio } from '@/types/rateio';
import {
  TIPO_DOCUMENTO_FISCAL_LABEL,
  type DocumentoFiscal,
  type DocumentoFiscalPayload,
  type TipoDocumentoFiscal,
} from '@/types/prestacaoBlocos';

/** O credor já gravado que não está entre os fornecedores ativos. */
const PRESERVADO = '__gravado__';

const rotuloBanco = (codigo: number) =>
  BANCO.find((b) => b.value === String(codigo))?.label ?? String(codigo);

/**
 * Lançamento da despesa no escopo do órgão.
 *
 * É o formulário da aba da prestação **menos** o que só existe lá: o contrato
 * da prestação e o percentual do rateio. Os dois dependem do ajuste, e aqui
 * ainda não se sabe qual — a nota pode acabar em cinco prestações diferentes.
 * O que se guarda aqui é o **método** de rateio; o percentual é calculado
 * quando uma prestação se apropria da nota.
 *
 * O **Item da Proposta** (a rubrica do Plano de Aplicação) fica aqui mesmo,
 * apesar de o plano ser do ajuste: quem lança a nota sabe a que rubrica ela
 * pertence, e adiar essa informação para a apropriação faria alguém reabrir
 * cem notas meses depois para dizer o que já sabia no dia. As sugestões vêm
 * dos planos de **todos** os ajustes do órgão, e o campo aceita o que não
 * estiver neles.
 */
export function DespesaForm({
  item,
  onSuccess,
  onCancel,
}: {
  item: DocumentoFiscal | null;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [numero, setNumero] = useState(item?.numero ?? '');
  const [tipoDoc, setTipoDoc] = useState<TipoDocumentoFiscal | ''>(item?.tipoDocumento ?? '');
  const [descricao, setDescricao] = useState(item?.descricao ?? '');
  const [dataEmissao, setDataEmissao] = useState(item?.dataEmissao ?? '');
  const [dataVencimento, setDataVencimento] = useState(item?.dataVencimento ?? '');
  const [estadoEmissor, setEstadoEmissor] = useState(
    item?.estadoEmissor != null ? String(item.estadoEmissor) : '',
  );
  const [bruto, setBruto] = useState(item ? numeroParaMascaraMoeda(item.valorBruto) : '');
  /*
   * As retenções, uma linha por tributo.
   *
   * Nota antiga tem o valor num campo só e, às vezes, um tipo. Ela abre como
   * **uma** linha: sem isso, editar uma nota antiga mostraria o quadro vazio e
   * salvar apagaria a retenção que estava lá.
   */
  const [retencoes, setRetencoes] = useState<LinhaRetencao[]>(() => {
    if (item?.retencoes?.length)
      return item.retencoes.map((r) => ({ tipo: r.tipo, valor: numeroParaMascaraMoeda(r.valor) }));
    if (item && item.valorEncargos > 0)
      return [{ tipo: item.retencaoTipo ?? '', valor: numeroParaMascaraMoeda(item.valorEncargos) }];
    return [];
  });
  const [categoria, setCategoria] = useState(item ? String(item.categoriaDespesaTipo) : '');
  const [propostaCategoria, setPropostaCategoria] = useState(item?.propostaCategoria ?? '');
  const [propostaSubcategoria, setPropostaSubcategoria] = useState(item?.propostaSubcategoria ?? '');
  const [rubricas, setRubricas] = useState<RubricaDoPlano[]>([]);
  /*
   * O contrato vem do cadastro, não da digitação.
   *
   * Era texto livre, e por isso "12/2025" e "012/2025" eram dois contratos
   * diferentes para o sistema e o mesmo para o mundo — nada reunia as notas de
   * um contrato, e nada conferia se o credor batia.
   *
   * O número continua sendo gravado: é **fotografia**, igual ao credor.
   * Renumerar o contrato no cadastro não pode reescrever o que a nota declarou.
   */
  const [contratoFirmadoId, setContratoFirmadoId] = useState(item?.contratoFirmadoId ?? '');
  const [contratoNumero, setContratoNumero] = useState(item?.contratoNumero ?? '');
  const [contratos, setContratos] = useState<Contrato[]>([]);

  /*
   * Esta despesa é uma **folha de pagamento**.
   *
   * A folha não é documento fiscal: a norma manda transmiti-la só no bloco
   * Pagamentos, com número 9999, e proíbe registrá-la em Documentos Fiscais.
   * Mas ela é despesa — entra no plano, nos relatórios e na conciliação —, e
   * era por isso que acabava lançada aqui com um número inventado e o CNPJ da
   * própria entidade como credor.
   *
   * Com a marca, as duas coisas passam a ser verdade: a despesa existe aqui
   * dentro com o número que o operador reconhece ("Folha Abril/2026"), e o
   * documento que vai ao Tribunal não a traz — só o pagamento dela, com 9999.
   */
  const [folha, setFolha] = useState(item?.folhaPagamento ?? false);
  const [credorId, setCredorId] = useState('');
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([]);

  const [rateioProveniente, setRateioProveniente] = useState(item?.rateioProveniente ?? false);
  const [rateioId, setRateioId] = useState(item?.rateioId ?? '');
  const [rateios, setRateios] = useState<Rateio[]>([]);

  const [erro, setErro] = useState<string | null>(null);
  const [cadastrandoCredor, setCadastrandoCredor] = useState(false);
  const { ajusteId } = useAjusteExecucao();

  /*
   * Pagar no mesmo lançamento.
   *
   * Boa parte da despesa chega com o comprovante de pagamento junto, e separar
   * as duas coisas obriga a abrir outra tela, reencontrar a nota num combo e
   * redigitar o que já estava à vista. Aqui o pagamento nasce ligado à nota
   * que acabou de ser gravada.
   *
   * **Só na nota nova e só na não rateada.** Na rateada o valor não é da nota,
   * é a parcela de cada parceria, e quem calcula isso é o quadro da tela de
   * Pagamentos — repetir metade da regra aqui produziria o erro que o rateio
   * existe para impedir, e os totais fechariam. Na edição, o pagamento já
   * existe (ou não) e oferecer de novo convidaria à duplicidade.
   */
  const [pagarAgora, setPagarAgora] = useState(false);
  const [pgtoData, setPgtoData] = useState('');
  const [pgtoContaId, setPgtoContaId] = useState('');
  const [pgtoValor, setPgtoValor] = useState('');
  const [pgtoTransacao, setPgtoTransacao] = useState('');

  /*
   * O comprovante do pagamento, escolhido aqui e enviado ao **pagamento**.
   *
   * Fila separada da dos anexos da nota, e não é detalhe: o documento fiscal
   * e o comprovante têm donos diferentes. A nota comprova o que foi
   * contratado; o comprovante, que o dinheiro saiu — e é no lançamento do
   * pagamento que a fiscalização o procura. Misturar os dois faria o
   * comprovante subir como anexo da despesa, e ele sumiria da tela de
   * Pagamentos, que é onde se pergunta por ele.
   */
  const [pgtoPendentes, setPgtoPendentes] = useState<AnexoPendente[]>([]);
  const [contas, setContas] = useState<ContaBancaria[]>([]);
  const [pendentes, setPendentes] = useState<AnexoPendente[]>([]);

  /**
   * O id da despesa que acabou de nascer nesta sessão do formulário.
   *
   * Sem ele, o segundo clique em Salvar depois de uma falha de upload criaria
   * uma nota duplicada — e nota duplicada passa por toda validação, porque a
   * chave de número+credor é do órgão, não do formulário.
   */
  const [idSalvo, setIdSalvo] = useState<string | null>(null);
  const alvo = item?.id ?? idSalvo;
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let vivo = true;
    listarFornecedores({ filtros: { ativo: true }, page: 1, pageSize: 500, orderBy: 'nome', orderDir: 'asc' })
      .then((r) => vivo && setFornecedores(r.data))
      .catch(() => undefined);
    listarRateios({ page: 1, pageSize: 200, orderBy: 'vigenciaInicio', orderDir: 'desc' })
      .then((r) => vivo && setRateios(r.data))
      .catch(() => undefined);
    listarContratos({ filtros: { ativo: true }, page: 1, pageSize: 500, orderBy: 'numero', orderDir: 'asc' })
      .then((r) => vivo && setContratos(r.data))
      .catch(() => undefined);
    despesasApi
      .rubricas(ajusteId ?? undefined)
      .then((r) => vivo && setRubricas(r))
      .catch(() => undefined);
    // Só as contas **declaradas no ajuste em execução** — o mesmo recorte da
    // tela de Pagamentos. Oferecer a conta de outra parceria aqui seria o
    // erro que o portão da Execução existe para impedir.
    contasApi
      .listar(true, ajusteId ?? undefined)
      .then((r) => vivo && setContas(r))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [ajusteId]);

  // O credor gravado que não está entre os ativos vira opção própria: sem isso,
  // editar uma nota antiga abriria com o campo vazio, e salvar a apagaria.
  const credorForaDaLista = !!item && !fornecedores.some((f) => f.documento === item.credorNumeroDoc);

  useEffect(() => {
    if (!item) return;
    const achado = fornecedores.find((f) => f.documento === item.credorNumeroDoc);
    /*
     * Só semeia o que está em branco.
     *
     * O efeito depende de `fornecedores`, e a lista passou a crescer sem
     * recarregar a tela — ao cadastrar um credor daqui mesmo. Atribuindo
     * direto, esse cadastro **desfazia a escolha**: o efeito corria de novo e
     * devolvia o campo ao credor gravado na nota, sem nada explicando.
     */
    setCredorId((atual) => atual || (achado ? achado.id : PRESERVADO));
  }, [item, fornecedores]);

  const opcoesCredor: OpcaoCombo[] = [
    ...(credorForaDaLista && item
      ? [
          {
            value: PRESERVADO,
            label: item.credorNome || item.credorNumeroDoc,
            sub: `${item.credorTipoDoc} ${mascaraCpfCnpj(item.credorNumeroDoc)} · gravado nesta nota`,
          },
        ]
      : []),
    ...fornecedores.map((f) => ({
      value: f.id,
      label: f.nome,
      sub: `${f.documentoTipo} ${mascaraCpfCnpj(f.documento)}`,
    })),
  ];

  /*
   * O contrato gravado que saiu do cadastro (ou foi inativado) vira opção
   * própria — mesmo cuidado do credor: sem isso, editar uma nota antiga abriria
   * com o campo vazio, e salvar apagaria o vínculo sem ninguém pedir.
   */
  const contratoForaDaLista =
    !!item?.contratoFirmadoId && !contratos.some((c) => c.id === item.contratoFirmadoId);

  const opcoesContrato: OpcaoCombo[] = [
    ...(contratoForaDaLista && item
      ? [
          {
            value: item.contratoFirmadoId!,
            label: item.contratoNumero || 'contrato gravado nesta nota',
            sub: 'fora do cadastro ativo · gravado nesta nota',
          },
        ]
      : []),
    ...contratos.map((c) => ({
      value: c.id,
      label: `${c.numero} — ${c.credorNome}`,
      sub: `${mascaraCpfCnpj(c.credorDocumento)} · ${c.objeto}`,
    })),
  ];

  const contratoEscolhido = contratos.find((c) => c.id === contratoFirmadoId) ?? null;
  const credorEscolhido = fornecedores.find((f) => f.id === credorId) ?? null;

  /*
   * Credor divergente é **aviso, não bloqueio**.
   *
   * Nota de um credor apontando contrato de outro quase sempre é engano — mas
   * "quase" é o problema: cessão, sucessão e subcontratação existem. Recusar a
   * gravação obrigaria o usuário a mentir num campo para registrar o que de
   * fato aconteceu. Mostra-se a divergência; quem decide é ele.
   */
  const credorDivergente =
    !!contratoEscolhido &&
    !!credorEscolhido &&
    apenasDigitos(contratoEscolhido.credorDocumento) !== apenasDigitos(credorEscolhido.documento);

  /** O fornecedor do cadastro que é o credor do contrato — casado pelos dígitos do documento. */
  function fornecedorDoContrato(c: Contrato | null): Fornecedor | null {
    if (!c) return null;
    const doc = apenasDigitos(c.credorDocumento);
    return fornecedores.find((f) => apenasDigitos(f.documento) === doc) ?? null;
  }
  const credorDoContrato = fornecedorDoContrato(contratoEscolhido);

  const vigenciaContrato = contratoEscolhido
    ? `Vigência ${dataBr(contratoEscolhido.vigenciaInicio)} a ${contratoEscolhido.vigenciaFim ? dataBr(contratoEscolhido.vigenciaFim) : 'indeterminada'} · ${formatarMoeda(contratoEscolhido.valorMontante)}`
    : '';

  const dicaContrato: ReactNode = !contratoEscolhido ? (
    'Vem de Cadastro → Contratos.'
  ) : credorDivergente ? (
    <>
      Atenção: o contrato é de {contratoEscolhido.credorNome}, e o credor desta nota é outro.{' '}
      {credorDoContrato && (
        <button
          type="button"
          onClick={() => setCredorId(credorDoContrato.id)}
          className="font-semibold text-brand-600 underline hover:text-brand-700 dark:text-brand-400"
        >
          Usar o credor do contrato
        </button>
      )}
    </>
  ) : !folha && !credorDoContrato ? (
    `O credor do contrato (${contratoEscolhido.credorNome}) não está entre os fornecedores ativos — cadastre-o para lançar a nota.`
  ) : (
    vigenciaContrato
  );

  /*
   * Escolher o contrato traz o credor e a descrição.
   *
   * O contrato já diz quem é o credor e o que foi contratado; pedir os dois de
   * novo é convidar a nota a divergir do contrato que ela diz cumprir.
   *
   * **Só preenche o que está em branco**, ou o que o contrato anterior tinha
   * preenchido. Sobrescrever o credor que a pessoa escolheu esconderia
   * justamente a divergência que o aviso existe para mostrar — e ali há um
   * botão para adotar o do contrato, se for engano. Já a descrição que ainda
   * é o objeto do contrato anterior acompanha a troca: ninguém a digitou.
   */
  function escolherContrato(id: string) {
    const anterior = contratoEscolhido;
    setContratoFirmadoId(id);
    const c = contratos.find((x) => x.id === id) ?? null;
    setContratoNumero(c ? c.numero : '');
    if (!c) return;

    const fornecedor = fornecedorDoContrato(c);
    const credorDoAnterior = fornecedorDoContrato(anterior);
    if (!folha && fornecedor && (!credorId || credorId === credorDoAnterior?.id)) {
      setCredorId(fornecedor.id);
    }

    const atual = descricao.trim();
    if (!atual || (anterior && atual === anterior.objeto.trim())) {
      setDescricao(c.objeto);
    }
  }

  /*
   * Só os rateios vigentes na data de emissão.
   *
   * É para isso que o Período Adotado do cadastro existe: oferecer um método
   * que não valia na data levaria a nota a ser distribuída por uma regra que
   * não estava em vigor quando a despesa aconteceu.
   */
  const rateiosDisponiveis = dataEmissao ? vigentesEm(rateios, dataEmissao) : [];

  /*
   * A prévia da divisão — quanto desta nota cabe a cada ajuste.
   *
   * O percentual continua sendo gravado só na apropriação, e nada daqui é
   * enviado. Mas quem lança a nota precisa ver a divisão **no momento em que a
   * digita**: é aí que ele ainda sabe o que comprou e para quem, e é aí que um
   * método errado — ou um quadro que não inclui o ajuste em execução — custa
   * um clique para trocar. Descobrir isso no pagamento, dias depois, é
   * descobrir tarde.
   *
   * O valor dividido é o **líquido**, o mesmo do painel do Pagamento: ratear o
   * bruto mostraria aqui um número que o pagamento não repetiria.
   */
  const rateioEscolhido = rateioProveniente
    ? (rateios.find((r) => r.id === rateioId) ?? null)
    : null;
  const liquidoDaNota = Math.max(
    Math.round((moedaParaNumero(bruto) - somaRetencoes(retencoes)) * 100) / 100,
    0,
  );
  const parcelasDaNota = rateioEscolhido
    ? ratearValor(
        liquidoDaNota,
        rateioEscolhido.participantes.map((p) => ({ ajusteId: p.ajusteId, base: p.base })),
      )
    : [];
  const ajusteNoQuadro = !!rateioEscolhido?.participantes.some((p) => p.ajusteId === ajusteId);

  /*
   * A Categoria AUDESP sai do Plano de Aplicação desta parceria.
   *
   * A entidade só pode executar o que o plano prevê, e o servidor já recusa a
   * nota fora dele — mas só na **apropriação**, meses depois de alguém ter
   * escolhido uma das 88 opções. Oferecer as 88 era convidar ao erro que a
   * conferência depois aponta: aqui a lista já nasce recortada.
   *
   * **Plano sem categoria declarada oferece todas**, pelo mesmo critério do
   * `conferirNoPlano`: plano importado antes do campo não tem nenhuma, e
   * barrar tudo trancaria quem já opera para proteger de um erro que não se
   * sabe se existe.
   *
   * **A categoria já gravada permanece**, mesmo fora do plano — abrir uma nota
   * antiga com o campo em branco e salvá-la trocaria a classificação em
   * silêncio. É a mesma decisão da conta bancária inativada.
   */
  const categoriasDoPlano = useMemo(
    () => [...new Set(rubricas.map((r) => r.categoriaDespesaTipo).filter((c): c is number => c != null))],
    [rubricas],
  );

  const opcoesCategoria = useMemo(() => {
    if (!categoriasDoPlano.length) return CATEGORIA_DESPESA;
    const atual = apenasDigitos(categoria);
    const permitidas = new Set(categoriasDoPlano.map(String));
    return CATEGORIA_DESPESA.filter((o) => permitidas.has(o.value) || (!!atual && o.value === atual));
  }, [categoriasDoPlano, categoria]);

  /** Pagar junto só na nota **nova** e **não rateada** — ver o comentário do estado. */
  const podePagarAgora = !item && !rateioProveniente;

  const opcoesConta: OpcaoCombo[] = contas.map((c) => ({
    value: c.id,
    label: c.apelido || `${c.conta} — ${rotuloBanco(c.banco)}`,
    sub: `Ag. ${c.agencia} · c/ ${c.conta}${c.contaTipo === 2 ? ' (investimento)' : ''}`,
  }));

  async function submeter(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);

    if (!numero.trim()) return setErro('Informe o número do documento.');
    // Na folha não há credor a selecionar — e é justamente exigi-lo que fazia
    // inventar um, sempre o da própria entidade.
    if (!folha && !credorId) return setErro('Selecione o credor (Fornecedor / Prestador).');
    if (!descricao.trim()) return setErro('Informe a descrição.');
    if (!dataEmissao) return setErro('Informe a data de emissão.');
    if (dataVencimento && dataVencimento < dataEmissao)
      return setErro('A data de vencimento não pode ser anterior à data de emissão.');

    const vBruto = moedaParaNumero(bruto);
    const vRet = somaRetencoes(retencoes);
    if (vBruto <= 0) return setErro('Valor bruto inválido.');
    if (vRet >= vBruto) return setErro('A retenção deve ser menor que o valor bruto.');
    if (!categoria.trim()) return setErro('Informe a categoria de despesa AUDESP.');
    if (rateioProveniente && !rateioId) return setErro('Escolha o método de rateio.');

    /*
     * O pagamento é conferido **antes** de a nota ser criada.
     *
     * Deixar para o servidor recusaria depois de a despesa já existir, e o
     * usuário teria de ir a outra tela terminar o que começou aqui. O
     * servidor confere de novo — é ele quem de fato protege.
     */
    if (pagarAgora && podePagarAgora) {
      if (!pgtoData) return setErro('Informe a data do pagamento.');
      if (pgtoData < dataEmissao)
        return setErro('O pagamento não pode ser anterior à emissão do documento.');
      if (!pgtoContaId) return setErro('Selecione a conta que pagou.');
      const vPago = moedaParaNumero(pgtoValor);
      if (vPago <= 0) return setErro('Informe o valor pago.');
      if (vPago > vBruto + 0.005)
        return setErro(`O pagamento não pode passar do valor da nota (${formatarMoeda(vBruto)}).`);
    }

    // O credor é copiado do cadastro para a nota — fotografia, não vínculo: o
    // que o TCESP recebe precisa ser o credor na data da emissão.
    const escolhido = fornecedores.find((f) => f.id === credorId);
    // Na folha não há credor a escolher, e o servidor grava a ausência dele.
    if (!folha && !escolhido && credorId !== PRESERVADO)
      return setErro('Selecione o credor (Fornecedor / Prestador).');

    const payload: DocumentoFiscalPayload = {
      // A parceria vem do portão da Execução. Na nota rateada o servidor a
      // descarta: ela é de vários ajustes, e quem diz de quais é o quadro.
      ajusteId: ajusteId ?? null,
      numero: numero.trim(),
      /*
       * O credor é copiado do cadastro — fotografia, não vínculo.
       *
       * Na folha não há nenhum, e o servidor grava a ausência: mandar o do
       * registro anterior (`item!`) devolveria o CNPJ da entidade que a
       * marca veio justamente eliminar.
       */
      credorTipoDoc: folha ? 'CNPJ' : escolhido ? escolhido.documentoTipo : item!.credorTipoDoc,
      credorNumeroDoc: folha ? '' : escolhido ? escolhido.documento : item!.credorNumeroDoc,
      credorNome: folha ? null : escolhido ? escolhido.nome : item!.credorNome,
      contratoNumero: contratoNumero.trim() || null,
      contratoFirmadoId: contratoFirmadoId || null,
      descricao: descricao.trim(),
      dataEmissao,
      dataVencimento: dataVencimento || null,
      estadoEmissor: estadoEmissor ? Number(apenasDigitos(estadoEmissor)) : null,
      valorBruto: vBruto,
      valorEncargos: vRet,
      // A linha sem tributo escolhido não vai: é linha em branco que o usuário
      // acrescentou e não preencheu, não uma retenção sem tipo.
      retencoes: retencoes.flatMap((r) =>
        r.tipo && r.valor ? [{ tipo: r.tipo, valor: moedaParaNumero(r.valor) }] : [],
      ),
      folhaPagamento: folha,
      tipoDocumento: tipoDoc || null,
      categoriaDespesaTipo: Number(apenasDigitos(categoria)),
      propostaCategoria: propostaCategoria.trim() || null,
      propostaSubcategoria: propostaSubcategoria.trim() || null,
      rateioProveniente,
      rateioId: rateioProveniente ? rateioId : null,
    };

    setSalvando(true);
    try {
      let id: string;
      if (alvo) {
        await despesasApi.atualizar(alvo, payload);
        id = alvo;
      } else {
        id = (await despesasApi.criar(payload)).id;
      }

      /*
       * O pagamento vem depois da nota, porque precisa do id dela.
       *
       * Falha aqui **não desfaz a despesa**, e a tela não diz que desfez: ela
       * está gravada. O formulário passa a apontar para o registro criado
       * (`idSalvo`), e é isso que impede o segundo clique em Salvar de criar
       * uma nota duplicada — o mesmo cuidado dos anexos, e pela mesma razão:
       * duas notas do mesmo gasto ninguém percebe olhando.
       */
      if (pagarAgora && !alvo) {
        const conta = contas.find((c) => c.id === pgtoContaId);
        try {
          if (!conta) throw new Error('Selecione a conta que pagou.');
          if (conta.fonteRecursoTipo == null)
            throw new Error('Esta conta está sem fonte de recurso no cadastro.');
          const pagamento = await pagamentosOrgaoApi.criar({
            // A parceria vem do portão, como no lançamento avulso.
            ajusteId: ajusteId ?? null,
            documentoFiscalId: id,
            dataPagamento: pgtoData,
            valor: moedaParaNumero(pgtoValor),
            // Fonte e meio saem da conta, nunca da digitação — a mesma
            // decisão do lançamento de Receita e do de Pagamento.
            fonteRecursoTipo: conta.fonteRecursoTipo,
            meioPagamento: conta.contaTipo === 2 ? 'FUNDO_FIXO' : 'BANCO',
            banco: conta.banco,
            agencia: Number(apenasDigitos(conta.agencia)) || null,
            contaCorrente: conta.conta,
            numeroTransacao: pgtoTransacao.trim() || null,
          });

          /*
           * O comprovante sobe agora, porque o envio precisa do id do
           * pagamento — que só existe depois desta linha.
           *
           * Falha aqui **não** desfaz nada: a despesa e o pagamento estão
           * gravados, e dizer o contrário seria mentir. O arquivo é o único
           * que se perde, e a mensagem diz exatamente isso e onde retomar.
           */
          if (pgtoPendentes.length) {
            const r = await enviarPendentes('PAGAMENTO', pagamento.id, pgtoPendentes);
            if (r.falhas.length) {
              setIdSalvo(id);
              setPagarAgora(false);
              setPgtoPendentes([]);
              setErro(
                `A despesa e o pagamento foram salvos, mas o comprovante não subiu: ${r.falhas[0].motivo}. ` +
                  'Anexe pelo clipe da grade em Execução → Pagamentos.',
              );
              return;
            }
          }
        } catch (e) {
          setIdSalvo(id);
          setPagarAgora(false);
          setErro(
            `A despesa foi salva, mas o pagamento não: ${extrairMensagemErro(e, 'erro ao lançar o pagamento')}. ` +
              'Lance-o em Execução → Pagamentos.',
          );
          return;
        }
      }

      /*
       * Os arquivos escolhidos antes sobem agora — o envio precisa do id.
       *
       * Falha aqui **não** desfaz a despesa: ela está gravada, e dizer o
       * contrário seria mentir. O formulário fica aberto já apontando para o
       * registro criado, com os anexos no modo normal para tentar de novo.
       * Mesmo desenho do Pagamento, e pelo mesmo motivo — sem o `alvo`, o
       * segundo clique em Salvar criaria uma nota duplicada.
       */
      if (pendentes.length) {
        const { enviados, falhas } = await enviarPendentes('DESPESA', id, pendentes);
        if (falhas.length) {
          setIdSalvo(id);
          setPendentes(pendentes.filter((p) => !enviados.includes(p)));
          setErro(
            `Despesa salva, mas ${falhas.length} arquivo(s) não subiram: ` +
              `${falhas.map((f) => `${f.pendente.arquivo.name} (${f.motivo})`).join('; ')}. ` +
              'Tente anexar novamente abaixo.',
          );
          return;
        }
      }
      onSuccess();
    } catch (e) {
      setErro(extrairMensagemErro(e, 'Não foi possível salvar a despesa.'));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
    <form onSubmit={submeter} onKeyDown={enterComoTab} className="space-y-4">
      {erro && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      {/*
        A folha é a única despesa sem documento fiscal, e precisa se declarar
        antes de tudo: ela muda o que o formulário pede (não há credor) e o que
        o Tribunal recebe (o bloco documentos_fiscais não a traz).
      */}
      <label className="flex items-start gap-2 rounded-xl border border-ink-200 px-3 py-2 text-sm text-ink-700 dark:border-ink-700 dark:text-ink-200">
        <input
          type="checkbox"
          checked={folha}
          onChange={(e) => setFolha(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-ink-300 text-brand-500 focus:ring-brand-400 dark:border-ink-600 dark:bg-ink-800"
        />
        <span>
          Esta despesa é uma <strong>folha de pagamento</strong>
          <span className="block text-xs font-normal text-ink-400">
            A folha não tem documento fiscal nem credor. Ela conta no plano, nos relatórios e na
            conciliação, mas <strong>não é enviada</strong> em Documentos Fiscais — o pagamento
            dela vai ao Tribunal com o nº 9999, como o manual manda.
          </span>
        </span>
      </label>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
        <div className="sm:col-span-3">
          <Select
            label="Tipo do Documento Fiscal"
            name="tipoDoc"
            value={tipoDoc}
            onChange={(e) => setTipoDoc(e.target.value as TipoDocumentoFiscal)}
            options={(Object.keys(TIPO_DOCUMENTO_FISCAL_LABEL) as TipoDocumentoFiscal[]).map((t) => ({
              value: t,
              label: TIPO_DOCUMENTO_FISCAL_LABEL[t],
            }))}
            placeholder="Selecione..."
          />
        </div>
        <div className="sm:col-span-3">
          <Input
            label={folha ? 'Identificação da folha *' : 'Nº do documento *'}
            name="numero"
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
            hint={folha ? 'Só para você: não vai ao Tribunal.' : undefined}
          />
        </div>
        <div className="sm:col-span-2">
          <Input label="Data de emissão *" name="dataEmissao" type="date" value={dataEmissao} onChange={(e) => setDataEmissao(e.target.value)} />
        </div>
        {/*
         * O vencimento alimenta o Contas a Pagar ("o que pago semana que
         * vem?"). Opcional: nota sem ele continua valendo, só não cai em
         * janela nenhuma — e o relatório avisa quantas estão assim.
         */}
        <div className="sm:col-span-2">
          <Input
            label="Vencimento"
            name="dataVencimento"
            type="date"
            value={dataVencimento}
            min={dataEmissao || undefined}
            onChange={(e) => setDataVencimento(e.target.value)}
          />
        </div>
        <div className="sm:col-span-2">
          <SelectDominio label="UF emissor" name="estadoEmissor" value={apenasDigitos(estadoEmissor)} onChange={setEstadoEmissor} options={ESTADO_EMISSOR} />
        </div>

        {folha ? (
          <div className="sm:col-span-8">
            <p className="rounded-xl border border-dashed border-ink-300 px-3 py-2 text-sm text-ink-500 dark:border-ink-600 dark:text-ink-400">
              Folha de pagamento não tem credor — os empregados vão no bloco{' '}
              <strong>Relação de Empregados</strong> da prestação.
            </p>
          </div>
        ) : (
        <div className="sm:col-span-8">
          <Combobox
            label="Credor (Fornecedor / Prestador) *"
            name="credorId"
            value={credorId}
            onChange={setCredorId}
            options={opcoesCredor}
            placeholder={opcoesCredor.length ? 'Digite para localizar...' : 'Nenhum fornecedor ativo cadastrado'}
            disabled={!opcoesCredor.length}
            hint={
              /*
               * Cadastrar o credor sem sair daqui.
               *
               * A nota chega com um fornecedor que ninguém cadastrou ainda, e
               * mandar a pessoa a outra tela custa o formulário inteiro: ela
               * volta e redigita número, data, valor e descrição. O botão abre
               * o **mesmo** formulário do cadastro, num modal — não uma versão
               * reduzida, que gravaria fornecedor pela metade e faria a tela
               * de Fornecedores pedir o resto depois.
               */
              <>
                Vem de Cadastro → Fornecedores / Prestadores.{' '}
                <button
                  type="button"
                  onClick={() => setCadastrandoCredor(true)}
                  className="font-semibold text-brand-600 underline hover:text-brand-700 dark:text-brand-400"
                >
                  Cadastrar um agora
                </button>
              </>
            }
          />
        </div>
        )}
        <div className="sm:col-span-4">
          <Combobox
            label="Contrato (opcional)"
            name="contratoFirmadoId"
            value={contratoFirmadoId}
            onChange={escolherContrato}
            options={opcoesContrato}
            placeholder="Selecione o contrato..."
            hint={dicaContrato}
          />
        </div>

        <div className="sm:col-span-12">
          <Input label="Descrição *" name="descricao" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </div>

        <div className="sm:col-span-4">
          <Input label="Valor bruto (R$) *" name="bruto" value={bruto} onChange={(e) => setBruto(mascaraMoeda(e.target.value))} placeholder="0,00" inputMode="numeric" />
        </div>

        <div className="sm:col-span-12">
          <QuadroRetencoes
            linhas={retencoes}
            onChange={setRetencoes}
            valorBruto={bruto ? moedaParaNumero(bruto) : 0}
          />
        </div>

        <div className="sm:col-span-12">
          <SelectDominio
            label="Categoria de Despesa AUDESP *"
            name="categoria"
            value={apenasDigitos(categoria)}
            onChange={setCategoria}
            options={opcoesCategoria}
            hint={
              categoriasDoPlano.length
                ? `Só as ${categoriasDoPlano.length} categorias do Plano de Aplicação desta parceria. A entidade só pode executar o que o plano prevê.`
                : 'O Plano de Aplicação desta parceria não declara categorias AUDESP — por isso a lista traz todas. Declare-as no plano para a tela conferir sozinha.'
            }
          />
        </div>

        {/* Item da Proposta — a rubrica do Plano de Aplicação.
            É par com a categoria AUDESP, não substituto: o Tribunal recebe o
            código da tabela dele; o plano fala a língua do órgão ("Recursos
            Humanos / Salários"), e é por ela que se confere a execução contra
            o que foi pactuado. */}
        <div className="sm:col-span-6">
          <Input
            label="Item da Proposta — categoria"
            name="propostaCategoria"
            value={propostaCategoria}
            onChange={(e) => setPropostaCategoria(e.target.value)}
            list="rubricas-categoria"
            placeholder="ex.: Recursos Humanos"
            hint="Conforme o Plano de Aplicação desta parceria."
          />
          <datalist id="rubricas-categoria">
            {[...new Set(rubricas.map((r) => r.categoria))].map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <div className="sm:col-span-6">
          <Input
            label="Item da Proposta — subcategoria"
            name="propostaSubcategoria"
            value={propostaSubcategoria}
            onChange={(e) => setPropostaSubcategoria(e.target.value)}
            list="rubricas-subcategoria"
            placeholder="ex.: Salários"
          />
          {/* Filtrada pela categoria escolhida, quando ela bate com alguma do
              plano: oferecer "Salários" sob "Medicamentos" seria ruído. */}
          <datalist id="rubricas-subcategoria">
            {[
              ...new Set(
                rubricas
                  .filter((r) => !propostaCategoria.trim() || r.categoria === propostaCategoria)
                  .map((r) => r.subcategoria),
              ),
            ].map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </div>
      </div>

      {/* Anexos — a nota, o recibo e os documentos auxiliares.
          Num cadastro novo o arquivo é escolhido aqui e sobe junto com a
          gravação: o envio precisa do id, mas o usuário não tem por que saber
          disso, nem voltar à tela depois para anexar. É a nota digitalizada
          que a fiscalização pede primeiro. */}
      <fieldset className="rounded-xl border border-ink-200 px-3 pb-3 pt-1 dark:border-ink-700">
        <legend className="px-1 text-[13px] font-normal text-ink-600 dark:text-ink-300">
          Arquivos <span className="text-ink-400">— nota, recibo e documentos auxiliares</span>
        </legend>
        <Anexos
          dono="DESPESA"
          donoId={alvo ?? undefined}
          tipos={['DOCUMENTO_FISCAL', 'RECIBO', 'DOCUMENTO_AUXILIAR']}
          pendentes={pendentes}
          onPendentes={setPendentes}
        />
      </fieldset>

      {/* Rateio — o método, não o percentual. Ver o comentário do componente. */}
      <fieldset className="rounded-xl border border-ink-200 px-3 pb-3 pt-1 dark:border-ink-700">
        <legend className="px-1 text-[13px] font-normal text-ink-600 dark:text-ink-300">
          Rateio <span className="text-ink-400">— para despesa que se divide entre ajustes</span>
        </legend>
        <label className="flex items-center gap-2 py-2 text-sm text-ink-700 dark:text-ink-200">
          <input
            type="checkbox"
            checked={rateioProveniente}
            onChange={(e) => setRateioProveniente(e.target.checked)}
            className="h-4 w-4 rounded border-ink-300 text-brand-500 focus:ring-brand-400 dark:border-ink-600 dark:bg-ink-800"
          />
          Proveniente de rateio
        </label>
        {rateioProveniente && (
          <div className="space-y-1">
            <Combobox
              label="Método de rateio *"
              name="rateioId"
              value={rateioId}
              onChange={setRateioId}
              options={rateiosDisponiveis.map((r) => ({ value: r.id, label: r.titulo }))}
              placeholder={
                !dataEmissao
                  ? 'Informe a data de emissão primeiro'
                  : rateiosDisponiveis.length
                    ? 'Selecione o método...'
                    : 'Nenhum rateio vigente na data de emissão'
              }
              disabled={!rateiosDisponiveis.length}
            />
            <p className="text-xs text-ink-400">
              Só aparecem os rateios <strong>vigentes na data de emissão</strong>. O percentual de
              cada ajuste é calculado na prestação de contas, não aqui.
            </p>

            {/* A divisão, enquanto se digita — ver o comentário do cálculo. */}
            {rateioEscolhido &&
              (rateioEscolhido.participantes.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                  Este rateio está <strong>sem ajustes no quadro</strong>: não há como dividir a
                  nota. Acerte o quadro em Cadastro → Financeiro → Rateio.
                </div>
              ) : (
                <div className="rounded-xl border border-brand-200 bg-brand-50/60 px-4 py-3 dark:border-brand-500/30 dark:bg-brand-500/10">
                  <p className="text-sm font-medium text-ink-800 dark:text-ink-100">
                    Divisão desta nota — {rateioEscolhido.titulo}
                  </p>
                  <p className="mb-2 text-xs text-ink-500 dark:text-ink-400">
                    {liquidoDaNota > 0
                      ? `Líquido de ${formatarMoeda(liquidoDaNota)} dividido pelo quadro do rateio.`
                      : 'Informe o valor bruto para ver quanto cabe a cada ajuste.'}
                  </p>

                  <QuadroDivisao
                    participantes={rateioEscolhido.participantes}
                    parcelas={parcelasDaNota}
                    ajusteSelecionado={ajusteId}
                    marca="em execução"
                  />

                  <p className="mt-2 text-xs text-ink-400">
                    Prévia: a nota é de <strong>todas</strong> as parcerias do quadro, e por isso
                    não fica presa a um ajuste. Quem grava o percentual é o servidor, quando uma
                    prestação se apropria dela; o pagamento de cada parcela é lançado em Execução →
                    Pagamentos.
                  </p>
                  {!ajusteNoQuadro && (
                    <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                      O ajuste em execução não está neste quadro — nenhuma parte desta nota caberá a
                      ele.
                    </p>
                  )}
                </div>
              ))}
          </div>
        )}
      </fieldset>

      {/* Pagar no mesmo lançamento — ver o comentário do estado. */}
      {podePagarAgora && (
        <fieldset className="rounded-xl border border-ink-200 px-3 pb-3 pt-1 dark:border-ink-700">
          <legend className="px-1 text-[13px] font-normal text-ink-600 dark:text-ink-300">
            Pagamento <span className="text-ink-400">— quando a nota já vem paga</span>
          </legend>
          <label className="flex items-center gap-2 py-2 text-sm text-ink-700 dark:text-ink-200">
            <input
              type="checkbox"
              checked={pagarAgora}
              onChange={(e) => {
                setPagarAgora(e.target.checked);
                // Semeia o que já se sabe: hoje, e o líquido da nota. São os
                // dois campos que o operador digitaria igual em 9 de 10 vezes.
                if (e.target.checked) {
                  if (!pgtoData) setPgtoData(new Date().toISOString().slice(0, 10));
                  if (!pgtoValor && liquidoDaNota > 0)
                    setPgtoValor(numeroParaMascaraMoeda(liquidoDaNota));
                } else {
                  // Desmarcou: não haverá pagamento, e sem ele o comprovante
                  // não tem dono. Guardá-lo na memória da tela o faria sumir
                  // em silêncio — o defeito que a escolha antecipada existe
                  // justamente para não cometer.
                  setPgtoPendentes([]);
                }
              }}
              className="h-4 w-4 rounded border-ink-300 text-brand-500 focus:ring-brand-400 dark:border-ink-600 dark:bg-ink-800"
            />
            Lançar o pagamento junto com esta despesa
          </label>

          {pagarAgora &&
            (contas.length === 0 ? (
              /* Mesma frase das outras telas: vazio aqui não é "nenhuma conta
                 cadastrada", é "esta parceria não declara nenhuma". */
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                Esta parceria não declara nenhuma conta do cadastro — declare em{' '}
                <strong>Ajuste → Fontes de Recursos e Contas</strong>, ou lance o pagamento depois
                em Execução → Pagamentos.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="sm:col-span-3">
                  <Input
                    label="Data do pagamento *"
                    name="pgtoData"
                    type="date"
                    value={pgtoData}
                    min={dataEmissao || undefined}
                    onChange={(e) => setPgtoData(e.target.value)}
                    hint={dataEmissao ? `Não pode ser anterior a ${dataBr(dataEmissao)}.` : undefined}
                  />
                </div>
                <div className="sm:col-span-6">
                  <Combobox
                    label="Conta que pagou *"
                    name="pgtoContaId"
                    value={pgtoContaId}
                    onChange={setPgtoContaId}
                    options={opcoesConta}
                    placeholder="Selecione a conta..."
                    hint="Traz a fonte de recurso e o meio de pagamento."
                  />
                </div>
                <div className="sm:col-span-3">
                  <Input
                    label="Valor pago (R$) *"
                    name="pgtoValor"
                    value={pgtoValor}
                    onChange={(e) => setPgtoValor(mascaraMoeda(e.target.value))}
                    placeholder="0,00"
                    inputMode="numeric"
                    /* O líquido é o que sai da conta; a retenção é recolhida
                       depois, por guia. Mas o teto é o bruto, porque é o que o
                       servidor confere — e há nota paga pelo cheio. */
                    hint={liquidoDaNota > 0 ? `Líquido da nota: ${formatarMoeda(liquidoDaNota)}.` : undefined}
                  />
                </div>
                <div className="sm:col-span-12">
                  <Input
                    label="Nº da transação (opcional)"
                    name="pgtoTransacao"
                    value={pgtoTransacao}
                    onChange={(e) => setPgtoTransacao(e.target.value)}
                  />
                </div>

                {/*
                  O comprovante, no bloco do pagamento e não no da nota.
                  É o arquivo que a fiscalização pede quando pergunta se o
                  dinheiro de fato saiu, e ele vai para o **pagamento**: é lá
                  que ela o procura. Escolhido aqui, sobe sozinho assim que o
                  pagamento nasce.
                */}
                <div className="sm:col-span-12">
                  <fieldset className="rounded-xl border border-ink-200 px-3 pb-3 pt-1 dark:border-ink-700">
                    <legend className="px-1 text-[13px] font-normal text-ink-600 dark:text-ink-300">
                      Comprovante do pagamento
                    </legend>
                    <Anexos
                      dono="PAGAMENTO"
                      tipos={['COMPROVANTE_PAGAMENTO']}
                      pendentes={pgtoPendentes}
                      onPendentes={setPgtoPendentes}
                    />
                  </fieldset>
                </div>
              </div>
            ))}
        </fieldset>
      )}

      {/*
        Na nota rateada o pagamento não cabe aqui, e dizer por quê evita que
        alguém procure o campo que não existe.
      */}
      {!item && rateioProveniente && (
        <p className="text-xs text-ink-400">
          Nota rateada se paga em <strong>Execução → Pagamentos</strong>, onde o quadro mostra
          quanto cabe a cada parceria — aqui não haveria contra o que limitar o valor.
        </p>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        {/* Depois que a despesa nasceu, "Cancelar" já não cancela nada — e
            fechar sem recarregar deixaria a grade sem o registro que existe. */}
        <Button
          type="button"
          variant="secondary"
          onClick={idSalvo ? onSuccess : onCancel}
          disabled={salvando}
        >
          {idSalvo ? 'Fechar' : 'Cancelar'}
        </Button>
        <Button type="submit" disabled={salvando}>
          {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
          {salvando ? 'Salvando...' : 'Salvar'}
        </Button>
      </div>
    </form>

      {/*
        O cadastro de fornecedor, no mesmo formulário da tela dele.

        Fica **fora** do `<form>` da despesa — formulário dentro de formulário
        não é HTML válido, e o "Salvar" de dentro submeteria o de fora: a
        despesa seria gravada pela metade ao cadastrar o credor.
      */}
      <Modal
        open={cadastrandoCredor}
        onClose={() => setCadastrandoCredor(false)}
        title="Novo Fornecedor / Prestador"
        subtitle="O endereço é preenchido automaticamente pelo CEP."
        size="2xl"
      >
        <FornecedorForm
          onSuccess={(criado) => {
            if (criado) {
              setFornecedores((atual) => [...atual, criado]);
              setCredorId(criado.id);
            }
            setCadastrandoCredor(false);
          }}
          onCancel={() => setCadastrandoCredor(false)}
        />
      </Modal>
    </>
  );
}
