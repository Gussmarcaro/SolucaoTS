-- CreateEnum
CREATE TYPE "TipoOrgao" AS ENUM ('PREFEITURA_MUNICIPAL', 'CAMARA', 'AUTARQUIA_MUNICIPAL', 'CONSORCIO_MUNICIPAL', 'FUNDACAO_MUNICIPAL', 'FUNDO_PREVIDENCIA_MUNICIPAL', 'EMPRESA_PUBLICA', 'UNIDADE_SECRETARIA');

-- CreateEnum
CREATE TYPE "Periodicidade" AS ENUM ('ANUAL', 'QUADRIMESTRAL');

-- CreateEnum
CREATE TYPE "TipoAjuste" AS ENUM ('CONTRATO_GESTAO', 'CONVENIO', 'TERMO_COLABORACAO', 'TERMO_FOMENTO', 'TERMO_PARCERIA');

-- CreateEnum
CREATE TYPE "StatusAjuste" AS ENUM ('EM_ELABORACAO', 'ENVIADO');

-- CreateEnum
CREATE TYPE "StatusPrestacao" AS ENUM ('EM_ELABORACAO', 'ENVIADO', 'ARMAZENADO', 'REJEITADO', 'SUBSTITUIDO', 'EXCLUIDO');

-- CreateEnum
CREATE TYPE "AcaoPermissao" AS ENUM ('CREATE', 'READ', 'UPDATE', 'DELETE', 'APPROVE');

-- CreateEnum
CREATE TYPE "PrioridadeTarefa" AS ENUM ('BAIXA', 'MEDIA', 'ALTA', 'URGENTE');

-- CreateEnum
CREATE TYPE "StatusTarefa" AS ENUM ('PENDENTE', 'EM_ANDAMENTO', 'CONCLUIDA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "TipoCompromisso" AS ENUM ('REUNIAO_MONITORAMENTO', 'VISITA_IN_LOCO', 'COMISSAO_AVALIACAO', 'AUDIENCIA_PUBLICA', 'TCESP', 'OUTRO');

-- CreateEnum
CREATE TYPE "StatusCompromisso" AS ENUM ('AGENDADO', 'REALIZADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "VisibilidadeCompromisso" AS ENUM ('PARTICULAR', 'RESTRITO', 'ORGAO');

-- CreateEnum
CREATE TYPE "Recorrencia" AS ENUM ('NAO_REPETE', 'DIARIA', 'SEMANAL', 'MENSAL', 'ANUAL');

-- CreateEnum
CREATE TYPE "TipoDocumento" AS ENUM ('CPF', 'CNPJ', 'RNE');

-- CreateEnum
CREATE TYPE "TipoVigencia" AS ENUM ('PRE_ESTABELECIDA', 'INDETERMINADA');

-- CreateEnum
CREATE TYPE "MeioPagamento" AS ENUM ('BANCO', 'FUNDO_FIXO');

-- CreateEnum
CREATE TYPE "MetodoRateio" AS ENUM ('RECEITA', 'COLABORADORES', 'OUTROS');

-- CreateEnum
CREATE TYPE "TipoRetencao" AS ENUM ('IRRF', 'ISSQN', 'PIS', 'COFINS', 'IR', 'CSSL', 'INSS');

-- CreateEnum
CREATE TYPE "TipoDocumentoFiscal" AS ENUM ('NOTA_FISCAL', 'NOTA_FISCAL_ELETRONICA', 'NOTA_PRESTACAO_SERVICOS', 'NOTA_PRESTACAO_SERVICOS_ELETRONICA', 'RECIBO', 'FATURA');

-- CreateEnum
CREATE TYPE "ResultadoAnaliseGlosa" AS ENUM ('APROVADO', 'APROVADO_PARCIALMENTE', 'REPROVADO');

-- CreateEnum
CREATE TYPE "ConclusaoRelatorio" AS ENUM ('FAVORAVEL_SEM_RESSALVAS', 'FAVORAVEL_COM_RESSALVAS', 'DESFAVORAVEL');

-- CreateEnum
CREATE TYPE "ResultadoMeta" AS ENUM ('CUMPRIDA', 'NAO_CUMPRIDA', 'CUMPRIDA_PARCIALMENTE');

-- CreateEnum
CREATE TYPE "TipoMeta" AS ENUM ('QUANTITATIVA', 'QUALITATIVA_QUANTIFICAVEL', 'QUALITATIVA_NAO_QUANTIFICAVEL');

-- CreateEnum
CREATE TYPE "PeriodicidadeMeta" AS ENUM ('MENSAL', 'BIMESTRAL', 'TRIMESTRAL', 'QUADRIMESTRAL', 'SEMESTRAL', 'EXERCICIO', 'UNICA');

-- CreateEnum
CREATE TYPE "QualificadorMeta" AS ENUM ('IGUAL_A', 'MAIOR_QUE', 'MAIOR_OU_IGUAL_A', 'MENOR_QUE', 'MENOR_OU_IGUAL_A', 'REDUZIR_EM', 'AUMENTAR_EM');

-- CreateEnum
CREATE TYPE "TipoConselho" AS ENUM ('ADMINISTRACAO', 'FISCAL', 'ESPECIAIS');

-- CreateEnum
CREATE TYPE "TipoDocumentoRegularidade" AS ENUM ('FEDERAL', 'ESTADUAL', 'MUNICIPAL', 'FGTS', 'TRABALHISTA', 'CEBAS', 'UTILIDADE_PUBLICA', 'ENTIDADE_BENEFICENTE', 'OUTRAS');

-- CreateEnum
CREATE TYPE "TipoLancamentoExtrato" AS ENUM ('CREDITO', 'DEBITO');

-- CreateEnum
CREATE TYPE "TipoAnexo" AS ENUM ('DOCUMENTO_FISCAL', 'RECIBO', 'DOCUMENTO_AUXILIAR', 'COMPROVANTE_PAGAMENTO');

-- CreateEnum
CREATE TYPE "AcaoAuditoria" AS ENUM ('ALTERACAO', 'EXCLUSAO', 'INATIVACAO', 'REATIVACAO', 'CRIACAO', 'VISUALIZACAO');

-- CreateTable
CREATE TABLE "Cliente" (
    "id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "codigoMunicipio" INTEGER NOT NULL,
    "codigoEntidade" INTEGER NOT NULL,
    "tipoOrgao" "TipoOrgao" NOT NULL,
    "empenhaRepasse" BOOLEAN NOT NULL DEFAULT true,
    "periodicidade" "Periodicidade" NOT NULL,
    "cnpj" VARCHAR(14) NOT NULL,
    "autoridadeNome" TEXT,
    "autoridadeCargo" TEXT,
    "autoridadeCpf" VARCHAR(11),
    "ordenadorNome" TEXT,
    "ordenadorCargo" TEXT,
    "ordenadorCpf" VARCHAR(11),
    "buscaTexto" TEXT NOT NULL DEFAULT '',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Usuario" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "grupoUsuarioId" UUID,
    "nome" TEXT NOT NULL,
    "documento" VARCHAR(14) NOT NULL,
    "cep" VARCHAR(8) NOT NULL,
    "logradouro" TEXT NOT NULL,
    "numero" VARCHAR(20),
    "complemento" TEXT,
    "bairro" TEXT NOT NULL,
    "cidade" TEXT NOT NULL,
    "uf" VARCHAR(2) NOT NULL,
    "email" TEXT NOT NULL,
    "celular" VARCHAR(11) NOT NULL,
    "buscaTexto" TEXT NOT NULL DEFAULT '',
    "fotoArquivo" BYTEA,
    "fotoArquivoChave" TEXT,
    "fotoArquivoTipo" VARCHAR(40),
    "fotoArquivoTamanho" INTEGER,
    "fotoAtualizadaEm" TIMESTAMP(3),
    "senhaHash" TEXT,
    "resetTokenHash" VARCHAR(64),
    "resetTokenExpiresAt" TIMESTAMP(3),
    "suporte" BOOLEAN NOT NULL DEFAULT false,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Empresa" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "razaoSocial" TEXT NOT NULL,
    "nomeFantasia" TEXT,
    "cnpj" VARCHAR(14) NOT NULL,
    "inscricaoEstadual" VARCHAR(20),
    "inscricaoMunicipal" VARCHAR(20),
    "cep" VARCHAR(8) NOT NULL,
    "logradouro" TEXT NOT NULL,
    "numero" VARCHAR(20),
    "complemento" TEXT,
    "bairro" TEXT NOT NULL,
    "cidade" TEXT NOT NULL,
    "uf" VARCHAR(2) NOT NULL,
    "email" TEXT NOT NULL,
    "telefoneFixo" VARCHAR(11),
    "whatsapp" VARCHAR(11),
    "buscaTexto" TEXT NOT NULL DEFAULT '',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Empresa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Fornecedor" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "documento" VARCHAR(14) NOT NULL,
    "documentoTipo" "TipoDocumento" NOT NULL,
    "inscricaoEstadual" VARCHAR(20),
    "cep" VARCHAR(8) NOT NULL,
    "logradouro" TEXT NOT NULL,
    "numero" VARCHAR(20),
    "complemento" TEXT,
    "bairro" TEXT NOT NULL,
    "cidade" TEXT NOT NULL,
    "uf" VARCHAR(2) NOT NULL,
    "email" TEXT NOT NULL,
    "telefoneFixo" VARCHAR(11),
    "whatsapp" VARCHAR(11),
    "buscaTexto" TEXT NOT NULL DEFAULT '',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Fornecedor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Colaborador" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "cpf" VARCHAR(11) NOT NULL,
    "cargo" TEXT NOT NULL,
    "cbo" VARCHAR(6),
    "cns" VARCHAR(15),
    "dataAdmissao" DATE NOT NULL,
    "dataDemissao" DATE,
    "salarioContratual" DECIMAL(15,2) NOT NULL,
    "buscaTexto" TEXT NOT NULL DEFAULT '',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Colaborador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContratoFirmado" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "numero" TEXT NOT NULL,
    "credorNome" TEXT NOT NULL,
    "credorDocumento" VARCHAR(14) NOT NULL,
    "credorDocumentoTipo" "TipoDocumento" NOT NULL,
    "naturezaContratacao" TEXT NOT NULL,
    "objeto" TEXT NOT NULL,
    "dataAssinatura" DATE NOT NULL,
    "vigenciaInicio" DATE NOT NULL,
    "vigenciaFim" DATE,
    "valorMontante" DECIMAL(15,2) NOT NULL,
    "buscaTexto" TEXT NOT NULL DEFAULT '',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContratoFirmado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BemCedido" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "descricao" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "identificador" TEXT NOT NULL,
    "valor" DECIMAL(15,2) NOT NULL,
    "dataCessao" DATE NOT NULL,
    "dataDevolucao" DATE,
    "observacao" TEXT,
    "buscaTexto" TEXT NOT NULL DEFAULT '',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BemCedido_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServidorCedidoCadastro" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "cpf" VARCHAR(11) NOT NULL,
    "cargoPublico" TEXT NOT NULL,
    "funcaoEntidade" TEXT NOT NULL,
    "onusPagamento" TEXT NOT NULL,
    "cargaHoraria" INTEGER,
    "remuneracaoBruta" DECIMAL(15,2) NOT NULL,
    "dataInicialCessao" DATE NOT NULL,
    "dataFinalCessao" DATE,
    "buscaTexto" TEXT NOT NULL DEFAULT '',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServidorCedidoCadastro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GrupoUsuario" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "descricao" TEXT,
    "buscaTexto" TEXT NOT NULL DEFAULT '',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GrupoUsuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Permissao" (
    "id" UUID NOT NULL,
    "modulo" TEXT NOT NULL,
    "acao" "AcaoPermissao" NOT NULL,
    "descricao" TEXT NOT NULL,

    CONSTRAINT "Permissao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GrupoUsuarioPermissao" (
    "grupoId" UUID NOT NULL,
    "permissaoId" UUID NOT NULL,

    CONSTRAINT "GrupoUsuarioPermissao_pkey" PRIMARY KEY ("grupoId","permissaoId")
);

-- CreateTable
CREATE TABLE "EntidadeBeneficiaria" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "razaoSocial" TEXT NOT NULL,
    "nomeFantasia" TEXT,
    "cnpj" VARCHAR(14) NOT NULL,
    "inscricaoEstadual" VARCHAR(20),
    "inscricaoMunicipal" VARCHAR(20),
    "dataConstituicao" DATE,
    "finalidadeDescricao" TEXT,
    "finalidadeArtigo" VARCHAR(120),
    "estatutoArquivo" BYTEA,
    "estatutoArquivoChave" TEXT,
    "estatutoArquivoNome" TEXT,
    "estatutoArquivoTamanho" INTEGER,
    "estatutoDataInicial" DATE,
    "estatutoDataAlteracao" DATE,
    "cep" VARCHAR(8) NOT NULL,
    "logradouro" TEXT NOT NULL,
    "numero" VARCHAR(20),
    "complemento" TEXT,
    "bairro" TEXT NOT NULL,
    "cidade" TEXT NOT NULL,
    "uf" VARCHAR(2) NOT NULL,
    "email" TEXT NOT NULL,
    "telefoneFixo" VARCHAR(11),
    "whatsapp" VARCHAR(11),
    "buscaTexto" TEXT NOT NULL DEFAULT '',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EntidadeBeneficiaria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MembroDiretoria" (
    "id" UUID NOT NULL,
    "entidadeBeneficiariaId" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "cpf" VARCHAR(11),
    "dataNascimento" DATE,
    "cep" VARCHAR(8),
    "logradouro" TEXT,
    "numero" VARCHAR(20),
    "complemento" TEXT,
    "bairro" TEXT,
    "cidade" TEXT,
    "uf" VARCHAR(2),
    "email" TEXT,
    "telefone" VARCHAR(11),
    "cargo" TEXT,
    "dataEntrada" DATE,
    "dataSaida" DATE,
    "ataDataEleicao" DATE,
    "ataDataRegistro" DATE,
    "ataLocalRegistro" TEXT,
    "possuiRemuneracao" BOOLEAN NOT NULL DEFAULT false,
    "remuneracaoDescricao" TEXT,
    "remuneracaoArtigo" TEXT,
    "remuneracaoValores" JSONB,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MembroDiretoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AtaDiretoriaArquivo" (
    "id" UUID NOT NULL,
    "entidadeBeneficiariaId" UUID NOT NULL,
    "arquivoNome" TEXT NOT NULL,
    "arquivoTamanho" INTEGER NOT NULL,
    "arquivo" BYTEA,
    "arquivoChave" TEXT,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AtaDiretoriaArquivo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MembroConselho" (
    "id" UUID NOT NULL,
    "entidadeBeneficiariaId" UUID NOT NULL,
    "tipoConselho" "TipoConselho" NOT NULL,
    "nome" TEXT NOT NULL,
    "cpf" VARCHAR(11),
    "dataNascimento" DATE,
    "cep" VARCHAR(8),
    "logradouro" TEXT,
    "numero" VARCHAR(20),
    "complemento" TEXT,
    "bairro" TEXT,
    "cidade" TEXT,
    "uf" VARCHAR(2),
    "email" TEXT,
    "telefone" VARCHAR(11),
    "cargo" TEXT,
    "dataEntrada" DATE,
    "dataSaida" DATE,
    "ataDataNomeacao" DATE,
    "ataDataRegistro" DATE,
    "ataLocalRegistro" TEXT,
    "ataArquivo" BYTEA,
    "ataArquivoChave" TEXT,
    "ataArquivoNome" TEXT,
    "ataArquivoTamanho" INTEGER,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MembroConselho_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentoRegularidade" (
    "id" UUID NOT NULL,
    "entidadeBeneficiariaId" UUID NOT NULL,
    "tipo" "TipoDocumentoRegularidade" NOT NULL,
    "arquivoNome" TEXT,
    "arquivo" BYTEA,
    "arquivoChave" TEXT,
    "arquivoTamanho" INTEGER,
    "dataGeracao" DATE,
    "dataVencimento" DATE,
    "publicacao" TEXT,
    "orgaoEmissor" TEXT,
    "legislacao" TEXT,
    "data" DATE,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocumentoRegularidade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Certidao" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "entidadeBeneficiariaId" UUID,
    "tipo" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "vigenciaInicial" DATE,
    "vigenciaFinal" DATE,
    "concluida" BOOLEAN NOT NULL DEFAULT false,
    "criadoPor" UUID,

    CONSTRAINT "Certidao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ajuste" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "entidadeBeneficiariaId" UUID NOT NULL,
    "tipoAjuste" "TipoAjuste" NOT NULL,
    "descricaoResumida" VARCHAR(80),
    "codigoAjuste" VARCHAR(30) NOT NULL,
    "numero" TEXT,
    "objeto" TEXT NOT NULL,
    "valorGlobal" DECIMAL(15,2) NOT NULL,
    "dataAssinatura" DATE NOT NULL,
    "vigenciaInicial" DATE,
    "vigenciaFinal" DATE,
    "periodicidade" "Periodicidade" NOT NULL,
    "status" "StatusAjuste" NOT NULL DEFAULT 'EM_ELABORACAO',
    "previsaoFederal" DECIMAL(15,2),
    "previsaoEstadual" DECIMAL(15,2),
    "previsaoMunicipal" DECIMAL(15,2),
    "responsavelNome" TEXT,
    "responsavelCpf" VARCHAR(11),
    "responsavelDataNascimento" DATE,
    "responsavelCep" VARCHAR(8),
    "responsavelLogradouro" TEXT,
    "responsavelNumero" VARCHAR(20),
    "responsavelComplemento" TEXT,
    "responsavelBairro" TEXT,
    "responsavelCidade" TEXT,
    "responsavelUf" VARCHAR(2),
    "responsavelEmail" TEXT,
    "responsavelTelefone" VARCHAR(11),
    "responsavelCargo" TEXT,
    "responsavelDataEntrada" DATE,
    "responsavelDataSaida" DATE,
    "termoCienciaArquivo" BYTEA,
    "termoCienciaArquivoChave" TEXT,
    "termoCienciaArquivoNome" TEXT,
    "termoCienciaArquivoTamanho" INTEGER,
    "ajusteAssinadoArquivo" BYTEA,
    "ajusteAssinadoArquivoChave" TEXT,
    "ajusteAssinadoArquivoNome" TEXT,
    "ajusteAssinadoArquivoTamanho" INTEGER,
    "publicacaoLocal" TEXT,
    "publicacaoLink" TEXT,
    "publicacaoData" DATE,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Ajuste_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TermoAditivo" (
    "id" UUID NOT NULL,
    "ajusteId" UUID NOT NULL,
    "numero" TEXT NOT NULL,
    "dataAssinatura" DATE NOT NULL,
    "valorAcrescido" DECIMAL(15,2),
    "valorSuprimido" DECIMAL(15,2),
    "novaVigenciaFinal" DATE,
    "objeto" TEXT,
    "criadoPor" UUID,

    CONSTRAINT "TermoAditivo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Programa" (
    "id" UUID NOT NULL,
    "ajusteId" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "criadoPor" UUID,

    CONSTRAINT "Programa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Meta" (
    "id" UUID NOT NULL,
    "programaId" UUID NOT NULL,
    "codigoMeta" TEXT NOT NULL,
    "nome" TEXT NOT NULL DEFAULT '',
    "descricao" TEXT,
    "tipo" "TipoMeta" NOT NULL DEFAULT 'QUANTITATIVA',
    "unidadeMedida" TEXT,
    "periodicidade" "PeriodicidadeMeta" NOT NULL DEFAULT 'MENSAL',
    "vigenciaInicio" DATE,
    "vigenciaFim" DATE,
    "criadoPor" UUID,

    CONSTRAINT "Meta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetaPeriodicidade" (
    "id" UUID NOT NULL,
    "metaId" UUID NOT NULL,
    "ano" INTEGER NOT NULL,
    "periodo" INTEGER NOT NULL,
    "qualificador" "QualificadorMeta" NOT NULL DEFAULT 'IGUAL_A',
    "quantidade" DECIMAL(15,2) NOT NULL,
    "criadoPor" UUID,

    CONSTRAINT "MetaPeriodicidade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanoAplicacaoItem" (
    "id" UUID NOT NULL,
    "ajusteId" UUID NOT NULL,
    "termoAditivoId" UUID,
    "categoria" TEXT NOT NULL,
    "subcategoria" TEXT NOT NULL,
    "categoriaDespesaTipo" INTEGER,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "ano" INTEGER NOT NULL,
    "mes" INTEGER NOT NULL,
    "valor" DECIMAL(15,2) NOT NULL,
    "descricao" TEXT,
    "criadoPor" UUID,

    CONSTRAINT "PlanoAplicacaoItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CronogramaDesembolsoItem" (
    "id" UUID NOT NULL,
    "ajusteId" UUID NOT NULL,
    "termoAditivoId" UUID,
    "categoria" TEXT,
    "subcategoria" TEXT,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "ano" INTEGER NOT NULL,
    "mes" INTEGER NOT NULL,
    "valor" DECIMAL(15,2) NOT NULL,
    "criadoPor" UUID,

    CONSTRAINT "CronogramaDesembolsoItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BemCedidoCadastro" (
    "id" UUID NOT NULL,
    "ajusteId" UUID NOT NULL,
    "identificador" TEXT NOT NULL,
    "data" DATE NOT NULL,
    "valor" DECIMAL(15,2) NOT NULL,
    "codigo" TEXT NOT NULL,
    "criadoPor" UUID,

    CONSTRAINT "BemCedidoCadastro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmpenhoCadastro" (
    "id" UUID NOT NULL,
    "ajusteId" UUID NOT NULL,
    "numeroEmpenho" VARCHAR(35) NOT NULL,
    "anoEmpenho" INTEGER NOT NULL,
    "retificacao" BOOLEAN NOT NULL DEFAULT false,
    "dataEmissaoEmpenho" DATE NOT NULL,
    "criadoPor" UUID,

    CONSTRAINT "EmpenhoCadastro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrestacaoContas" (
    "id" UUID NOT NULL,
    "ajusteId" UUID NOT NULL,
    "responsavelId" UUID,
    "tipoDocumento" TEXT NOT NULL,
    "ano" INTEGER NOT NULL,
    "mes" INTEGER NOT NULL,
    "status" "StatusPrestacao" NOT NULL DEFAULT 'EM_ELABORACAO',
    "saldoFundoFixo" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "protocolo" TEXT,
    "ehRetificacao" BOOLEAN NOT NULL DEFAULT false,
    "declaracaoNegativa" BOOLEAN NOT NULL DEFAULT false,
    "dataEnvio" TIMESTAMP(3),
    "inconformidades" JSONB,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrestacaoContas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AjustesSaldo" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "retificacaoRepasses" JSONB NOT NULL DEFAULT '[]',
    "inclusaoRepasses" JSONB NOT NULL DEFAULT '[]',
    "retificacaoPagamentos" JSONB NOT NULL DEFAULT '[]',
    "inclusaoPagamentos" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "AjustesSaldo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DadosGeraisBeneficiaria" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "identCertidaoDadosGerais" TEXT,
    "identCertidaoCorpoDiretivo" TEXT,
    "identCertidaoMembrosConselho" TEXT,
    "identCertidaoResponsaveis" TEXT,

    CONSTRAINT "DadosGeraisBeneficiaria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResponsaveisConcessor" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "identCertidaoResponsaveis" TEXT,
    "identCertidaoComissaoAvaliacao" TEXT,
    "identCertidaoControleInterno" TEXT,
    "identCertidaoFiscalizacaoExecucao" TEXT,

    CONSTRAINT "ResponsaveisConcessor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeclaracoesPrestacao" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "houveContratacao" BOOLEAN,
    "empresasPertencentes" JSONB NOT NULL DEFAULT '[]',
    "houveParticipacao" BOOLEAN,
    "participacoes" JSONB NOT NULL DEFAULT '[]',
    "comprasAdequadas" BOOLEAN,

    CONSTRAINT "DeclaracoesPrestacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ParecerConclusivo" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "identificacaoParecer" TEXT,
    "conclusaoParecer" INTEGER,
    "consideracoesParecer" TEXT,
    "declaracoes" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "ParecerConclusivo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transparencia" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "mantemSitio" BOOLEAN,
    "sitios" JSONB NOT NULL DEFAULT '[]',
    "requisitos781" JSONB NOT NULL DEFAULT '[]',
    "requisitos83" JSONB NOT NULL DEFAULT '[]',
    "requisitosDivulgacao" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "Transparencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DemonstracoesContabeis" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "publicacoes" JSONB NOT NULL DEFAULT '[]',
    "respNumeroCrc" TEXT,
    "respCpf" TEXT,
    "respSituacaoRegular" BOOLEAN,

    CONSTRAINT "DemonstracoesContabeis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicacaoParecerAta" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "itens" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "PublicacaoParecerAta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicacaoRelatorioAtividades" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "houvePublicacaoExercicio" BOOLEAN,
    "publicacoes" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "PublicacaoRelatorioAtividades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrestacaoContasEntidade" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "dataPrestacao" TEXT,
    "periodoReferenciaInicial" TEXT,
    "periodoReferenciaFinal" TEXT,

    CONSTRAINT "PrestacaoContasEntidade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RelatorioFinal" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "houveEmissao" BOOLEAN,
    "conclusao" INTEGER,
    "justificativa" TEXT,

    CONSTRAINT "RelatorioFinal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegulamentoCompras" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "houvePublicacaoInicial" BOOLEAN,
    "publicacoesInicial" JSONB NOT NULL DEFAULT '[]',
    "houveAlteracao" BOOLEAN,
    "houvePublicacaoAlterado" BOOLEAN,
    "publicacoesAlteracao" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "RegulamentoCompras_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExtratoFisicoFinanceiro" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "haExtrato" BOOLEAN,
    "extratoConformeModelo" BOOLEAN,
    "publicacoes" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "ExtratoFisicoFinanceiro_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TermoBensCedidos" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "termoCessaoPermissao" BOOLEAN,

    CONSTRAINT "TermoBensCedidos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RelacaoEmpregado" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "cpf" VARCHAR(11) NOT NULL,
    "dataAdmissao" DATE NOT NULL,
    "dataDemissao" DATE,
    "cbo" VARCHAR(6) NOT NULL,
    "cns" VARCHAR(15),
    "salarioContratual" DECIMAL(15,2) NOT NULL,
    "periodos" JSONB NOT NULL,
    "criadoPor" UUID,

    CONSTRAINT "RelacaoEmpregado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BemPrestacao" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "categoria" TEXT NOT NULL,
    "numeroPatrimonio" TEXT,
    "descricao" TEXT NOT NULL,
    "data" DATE NOT NULL,
    "valor" DECIMAL(15,2),
    "criadoPor" UUID,

    CONSTRAINT "BemPrestacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contrato" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "numero" TEXT NOT NULL,
    "credorTipoDoc" "TipoDocumento" NOT NULL,
    "credorNumeroDoc" TEXT NOT NULL,
    "credorNome" TEXT,
    "dataAssinatura" DATE NOT NULL,
    "vigenciaTipo" "TipoVigencia" NOT NULL,
    "vigenciaDataInicial" DATE NOT NULL,
    "vigenciaDataFinal" DATE,
    "objeto" TEXT NOT NULL,
    "naturezaContratacao" INTEGER[],
    "naturezaOutro" TEXT,
    "criterioSelecao" INTEGER,
    "criterioSelecaoOutro" TEXT,
    "artigoRegulamentoCompras" TEXT,
    "valorMontante" DECIMAL(15,2) NOT NULL,
    "valorTipo" INTEGER,
    "categoriaDespesaTipo" INTEGER,
    "propostaCategoria" TEXT,
    "propostaSubcategoria" TEXT,
    "criadoPor" UUID,

    CONSTRAINT "Contrato_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentoFiscal" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "prestacaoId" UUID,
    "ajusteId" UUID,
    "numero" TEXT NOT NULL,
    "credorTipoDoc" "TipoDocumento" NOT NULL,
    "credorNumeroDoc" TEXT NOT NULL,
    "credorNome" TEXT,
    "contratoNumero" TEXT,
    "contratoFirmadoId" UUID,
    "contratoId" UUID,
    "descricao" TEXT NOT NULL,
    "dataEmissao" DATE NOT NULL,
    "estadoEmissor" INTEGER,
    "valorBruto" DECIMAL(15,2) NOT NULL,
    "valorEncargos" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "retencaoTipo" "TipoRetencao",
    "tipoDocumento" "TipoDocumentoFiscal",
    "categoriaDespesaTipo" INTEGER NOT NULL,
    "folhaPagamento" BOOLEAN NOT NULL DEFAULT false,
    "propostaCategoria" TEXT,
    "propostaSubcategoria" TEXT,
    "arquivo" BYTEA,
    "arquivoChave" TEXT,
    "arquivoNome" TEXT,
    "arquivoTamanho" INTEGER,
    "arquivoEnviadoEm" TIMESTAMP(3),
    "rateioId" UUID,
    "rateioProveniente" BOOLEAN NOT NULL DEFAULT false,
    "rateioPercentual" DECIMAL(5,2),
    "buscaTexto" TEXT NOT NULL DEFAULT '',
    "criadoPor" UUID,

    CONSTRAINT "DocumentoFiscal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContaBancaria" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "banco" INTEGER NOT NULL,
    "agencia" TEXT NOT NULL,
    "conta" TEXT NOT NULL,
    "contaTipo" INTEGER,
    "fonteRecursoTipo" INTEGER,
    "apelido" TEXT,
    "observacao" TEXT,
    "buscaTexto" TEXT NOT NULL DEFAULT '',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContaBancaria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LancamentoExtrato" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "banco" INTEGER,
    "agencia" TEXT,
    "conta" TEXT,
    "fitId" TEXT NOT NULL,
    "data" DATE NOT NULL,
    "valor" DECIMAL(15,2) NOT NULL,
    "tipo" "TipoLancamentoExtrato" NOT NULL,
    "descricao" TEXT NOT NULL,
    "pagamentoId" UUID,
    "receitaId" UUID,
    "conciliadoEm" TIMESTAMP(3),
    "ignorado" BOOLEAN NOT NULL DEFAULT false,
    "observacao" TEXT,
    "criadoPor" UUID,

    CONSTRAINT "LancamentoExtrato_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GuiaRecolhimento" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "tipo" "TipoRetencao" NOT NULL,
    "ano" INTEGER NOT NULL,
    "mes" INTEGER NOT NULL,
    "valor" DECIMAL(15,2) NOT NULL,
    "dataVencimento" DATE,
    "dataPagamento" DATE,
    "numeroDocumento" VARCHAR(60),
    "observacao" TEXT,
    "buscaTexto" TEXT NOT NULL DEFAULT '',
    "criadoPor" UUID,

    CONSTRAINT "GuiaRecolhimento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Anexo" (
    "id" UUID NOT NULL,
    "tipo" "TipoAnexo" NOT NULL,
    "documentoFiscalId" UUID,
    "pagamentoId" UUID,
    "nome" TEXT NOT NULL,
    "tamanho" INTEGER NOT NULL,
    "conteudo" BYTEA,
    "chave" TEXT,
    "enviadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "criadoPor" UUID,

    CONSTRAINT "Anexo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RetencaoDocumentoFiscal" (
    "id" UUID NOT NULL,
    "documentoFiscalId" UUID NOT NULL,
    "tipo" "TipoRetencao" NOT NULL,
    "valor" DECIMAL(15,2) NOT NULL,

    CONSTRAINT "RetencaoDocumentoFiscal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrestacaoDocumentoFiscal" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "documentoFiscalId" UUID NOT NULL,
    "percentual" DECIMAL(5,2) NOT NULL DEFAULT 100,
    "contratoId" UUID,
    "criadoPor" UUID,

    CONSTRAINT "PrestacaoDocumentoFiscal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pagamento" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "ajusteId" UUID,
    "prestacaoId" UUID,
    "documentoFiscalId" UUID,
    "dataPagamento" DATE NOT NULL,
    "valor" DECIMAL(15,2) NOT NULL,
    "fonteRecursoTipo" INTEGER NOT NULL,
    "meioPagamento" "MeioPagamento" NOT NULL,
    "banco" INTEGER,
    "agencia" INTEGER,
    "contaCorrente" TEXT,
    "numeroTransacao" VARCHAR(40),
    "criadoPor" UUID,

    CONSTRAINT "Pagamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Disponibilidade" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "banco" INTEGER NOT NULL,
    "agencia" INTEGER NOT NULL,
    "conta" TEXT NOT NULL,
    "contaTipo" INTEGER NOT NULL,
    "saldoBancario" DECIMAL(15,2) NOT NULL,
    "saldoContabil" DECIMAL(15,2) NOT NULL,
    "criadoPor" UUID,

    CONSTRAINT "Disponibilidade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Receita" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "ajusteId" UUID,
    "prestacaoId" UUID,
    "tipo" TEXT NOT NULL,
    "descricao" TEXT,
    "dataPrevista" DATE,
    "dataRepasse" DATE,
    "fonteRecursoTipo" INTEGER,
    "valor" DECIMAL(15,2) NOT NULL,
    "contaBancariaId" UUID,
    "banco" INTEGER,
    "agencia" INTEGER,
    "contaCorrente" TEXT,
    "numeroTransacao" VARCHAR(40),
    "criadoPor" UUID,

    CONSTRAINT "Receita_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServidorCedido" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "cpf" VARCHAR(11) NOT NULL,
    "dataInicialCessao" DATE NOT NULL,
    "dataFinalCessao" DATE,
    "cargoPublico" TEXT NOT NULL,
    "funcaoEntidade" TEXT NOT NULL,
    "onusPagamento" INTEGER NOT NULL,
    "periodos" JSONB NOT NULL,
    "criadoPor" UUID,

    CONSTRAINT "ServidorCedido_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Desconto" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "data" DATE NOT NULL,
    "descricao" TEXT NOT NULL,
    "valor" DECIMAL(15,2) NOT NULL,
    "criadoPor" UUID,

    CONSTRAINT "Desconto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Devolucao" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "data" DATE NOT NULL,
    "naturezaDevolucaoTipo" INTEGER NOT NULL,
    "valor" DECIMAL(15,2) NOT NULL,
    "criadoPor" UUID,

    CONSTRAINT "Devolucao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Glosa" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "documentoFiscalId" UUID,
    "pagamentoData" DATE,
    "resultadoAnalise" "ResultadoAnaliseGlosa" NOT NULL,
    "valorGlosa" DECIMAL(15,2),
    "criadoPor" UUID,

    CONSTRAINT "Glosa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmpenhoPrestacao" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "numero" TEXT NOT NULL,
    "dataEmissao" DATE NOT NULL,
    "classificacaoEconomica" TEXT NOT NULL,
    "fonteRecursoTipo" INTEGER NOT NULL,
    "valor" DECIMAL(15,2) NOT NULL,
    "historico" TEXT,
    "cpfOrdenadorDespesa" VARCHAR(11) NOT NULL,
    "criadoPor" UUID,

    CONSTRAINT "EmpenhoPrestacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RepassePrestacao" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "empenhoId" UUID,
    "dataPrevista" DATE NOT NULL,
    "dataRepasse" DATE NOT NULL,
    "valorPrevisto" DECIMAL(15,2) NOT NULL,
    "valorRepasse" DECIMAL(15,2) NOT NULL,
    "justificativaDiferenca" TEXT,
    "tipoDocumentoBancario" INTEGER,
    "descricaoOutros" TEXT,
    "numeroDocumento" TEXT,
    "banco" INTEGER,
    "agencia" INTEGER,
    "conta" TEXT,
    "criadoPor" UUID,

    CONSTRAINT "RepassePrestacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RelatorioAtividadeMeta" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "nomePrograma" TEXT NOT NULL,
    "codigoMeta" TEXT NOT NULL,
    "periodo" INTEGER NOT NULL,
    "quantidadeRealizada" DECIMAL(15,2),
    "resultadoMeta" "ResultadoMeta",
    "justificativaPeriodo" TEXT,
    "metaAtendida" BOOLEAN,
    "justificativaMeta" TEXT,
    "criadoPor" UUID,

    CONSTRAINT "RelatorioAtividadeMeta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Projeto" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "ajusteId" UUID,
    "nome" TEXT NOT NULL,
    "criadoPor" UUID,

    CONSTRAINT "Projeto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tarefa" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "projetoId" UUID,
    "ajusteId" UUID,
    "compromissoId" UUID,
    "responsavelId" UUID,
    "titulo" TEXT NOT NULL,
    "descricao" TEXT,
    "prioridade" "PrioridadeTarefa" NOT NULL DEFAULT 'MEDIA',
    "prazoLegal" DATE NOT NULL,
    "status" "StatusTarefa" NOT NULL DEFAULT 'PENDENTE',
    "origemAlerta" TEXT,
    "concluidaEm" TIMESTAMP(3),
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tarefa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Compromisso" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "ajusteId" UUID,
    "tipo" "TipoCompromisso" NOT NULL DEFAULT 'OUTRO',
    "titulo" TEXT NOT NULL,
    "pauta" TEXT,
    "inicioEm" TIMESTAMP(3) NOT NULL,
    "fimEm" TIMESTAMP(3) NOT NULL,
    "diaInteiro" BOOLEAN NOT NULL DEFAULT false,
    "local" TEXT,
    "cor" TEXT,
    "visibilidade" "VisibilidadeCompromisso" NOT NULL DEFAULT 'ORGAO',
    "recorrencia" "Recorrencia" NOT NULL DEFAULT 'NAO_REPETE',
    "recorrenciaIntervalo" INTEGER,
    "recorrenciaAte" TIMESTAMP(3),
    "status" "StatusCompromisso" NOT NULL DEFAULT 'AGENDADO',
    "registro" TEXT,
    "responsavelId" UUID,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Compromisso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompromissoParticipante" (
    "compromissoId" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,

    CONSTRAINT "CompromissoParticipante_pkey" PRIMARY KEY ("compromissoId","usuarioId")
);

-- CreateTable
CREATE TABLE "CompromissoGrupo" (
    "compromissoId" UUID NOT NULL,
    "grupoId" UUID NOT NULL,

    CONSTRAINT "CompromissoGrupo_pkey" PRIMARY KEY ("compromissoId","grupoId")
);

-- CreateTable
CREATE TABLE "CompromissoAlerta" (
    "id" UUID NOT NULL,
    "compromissoId" UUID NOT NULL,
    "minutosAntes" INTEGER NOT NULL,

    CONSTRAINT "CompromissoAlerta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cbo" (
    "codigo" VARCHAR(6) NOT NULL,
    "titulo" TEXT NOT NULL,
    "buscaTexto" TEXT NOT NULL,

    CONSTRAINT "Cbo_pkey" PRIMARY KEY ("codigo")
);

-- CreateTable
CREATE TABLE "ClassificacaoEconomica" (
    "codigo" VARCHAR(8) NOT NULL,
    "exercicio" INTEGER NOT NULL,
    "categoria" VARCHAR(1) NOT NULL,
    "grupo" VARCHAR(1) NOT NULL,
    "modalidade" VARCHAR(2) NOT NULL,
    "elemento" VARCHAR(2) NOT NULL,
    "subelemento" VARCHAR(2) NOT NULL,
    "nome" TEXT NOT NULL,
    "escrituracao" TEXT,
    "entes" TEXT NOT NULL,
    "situacao" TEXT,
    "buscaTexto" TEXT NOT NULL,

    CONSTRAINT "ClassificacaoEconomica_pkey" PRIMARY KEY ("exercicio","codigo")
);

-- CreateTable
CREATE TABLE "EntidadeAudesp" (
    "codigoMunicipio" INTEGER NOT NULL,
    "codigoEntidade" INTEGER NOT NULL,
    "nomeMunicipio" TEXT NOT NULL,
    "nomeEntidade" TEXT NOT NULL,
    "tipoOrgao" "TipoOrgao",
    "periodicidade" "Periodicidade",
    "buscaTexto" TEXT NOT NULL,

    CONSTRAINT "EntidadeAudesp_pkey" PRIMARY KEY ("codigoMunicipio","codigoEntidade")
);

-- CreateTable
CREATE TABLE "ComponenteDespesa" (
    "tipo" TEXT NOT NULL,
    "codigo" VARCHAR(2) NOT NULL,
    "nome" TEXT NOT NULL,
    "buscaTexto" TEXT NOT NULL,

    CONSTRAINT "ComponenteDespesa_pkey" PRIMARY KEY ("tipo","codigo")
);

-- CreateTable
CREATE TABLE "RegistroAuditoria" (
    "id" UUID NOT NULL,
    "clienteId" UUID,
    "ocorridoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usuarioId" UUID,
    "usuarioNome" TEXT NOT NULL DEFAULT '(sistema)',
    "entidade" TEXT NOT NULL,
    "registroId" TEXT NOT NULL,
    "registroDescricao" TEXT,
    "acao" "AcaoAuditoria" NOT NULL,
    "alteracoes" JSONB,
    "rota" TEXT,

    CONSTRAINT "RegistroAuditoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Rateio" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "titulo" TEXT NOT NULL,
    "vigenciaInicio" DATE NOT NULL,
    "vigenciaFim" DATE NOT NULL,
    "metodo" "MetodoRateio" NOT NULL,
    "descricaoMetodo" TEXT,
    "observacoes" TEXT,
    "buscaTexto" TEXT NOT NULL DEFAULT '',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Rateio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateioParticipante" (
    "id" UUID NOT NULL,
    "rateioId" UUID NOT NULL,
    "ajusteId" UUID,
    "origem" TEXT,
    "base" DECIMAL(15,2) NOT NULL DEFAULT 0,

    CONSTRAINT "RateioParticipante_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AjusteFonteRecurso" (
    "id" UUID NOT NULL,
    "ajusteId" UUID NOT NULL,
    "fonteRecursoTipo" INTEGER NOT NULL,

    CONSTRAINT "AjusteFonteRecurso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AjusteContaBancaria" (
    "id" UUID NOT NULL,
    "ajusteId" UUID NOT NULL,
    "contaBancariaId" UUID,
    "banco" INTEGER NOT NULL,
    "agencia" INTEGER NOT NULL,
    "conta" TEXT NOT NULL,
    "contaTipo" INTEGER,
    "fonteRecursoTipo" INTEGER,
    "apelido" TEXT,

    CONSTRAINT "AjusteContaBancaria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SessaoAcesso" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,
    "usuarioNome" TEXT NOT NULL,
    "usuarioEmail" TEXT NOT NULL,
    "logonEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "logoutEm" TIMESTAMP(3),
    "ultimaAtividadeEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "lembrar" BOOLEAN NOT NULL DEFAULT false,
    "ip" VARCHAR(45),
    "navegador" VARCHAR(300),

    CONSTRAINT "SessaoAcesso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotaRapida" (
    "id" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,
    "texto" TEXT NOT NULL DEFAULT '',
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotaRapida_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NegativaAjuste" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "ano" INTEGER NOT NULL,
    "periodo" INTEGER NOT NULL,
    "tipoAjuste" "TipoAjuste" NOT NULL,
    "declaradaEm" DATE NOT NULL,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NegativaAjuste_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrestacaoEnvio" (
    "id" UUID NOT NULL,
    "prestacaoId" UUID NOT NULL,
    "ambiente" TEXT NOT NULL,
    "protocolo" TEXT NOT NULL,
    "retificacao" BOOLEAN NOT NULL DEFAULT false,
    "hash" TEXT NOT NULL,
    "documento" JSONB NOT NULL,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrestacaoEnvio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Cliente_cnpj_key" ON "Cliente"("cnpj");

-- CreateIndex
CREATE INDEX "Cliente_tipoOrgao_idx" ON "Cliente"("tipoOrgao");

-- CreateIndex
CREATE UNIQUE INDEX "Cliente_codigoMunicipio_codigoEntidade_key" ON "Cliente"("codigoMunicipio", "codigoEntidade");

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE INDEX "Usuario_clienteId_idx" ON "Usuario"("clienteId");

-- CreateIndex
CREATE INDEX "Usuario_grupoUsuarioId_idx" ON "Usuario"("grupoUsuarioId");

-- CreateIndex
CREATE INDEX "Usuario_cidade_idx" ON "Usuario"("cidade");

-- CreateIndex
CREATE INDEX "Usuario_uf_idx" ON "Usuario"("uf");

-- CreateIndex
CREATE INDEX "Usuario_resetTokenHash_idx" ON "Usuario"("resetTokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_clienteId_documento_key" ON "Usuario"("clienteId", "documento");

-- CreateIndex
CREATE INDEX "Empresa_clienteId_idx" ON "Empresa"("clienteId");

-- CreateIndex
CREATE INDEX "Empresa_cidade_idx" ON "Empresa"("cidade");

-- CreateIndex
CREATE INDEX "Empresa_uf_idx" ON "Empresa"("uf");

-- CreateIndex
CREATE INDEX "Empresa_ativo_idx" ON "Empresa"("ativo");

-- CreateIndex
CREATE UNIQUE INDEX "Empresa_clienteId_cnpj_key" ON "Empresa"("clienteId", "cnpj");

-- CreateIndex
CREATE INDEX "Fornecedor_clienteId_idx" ON "Fornecedor"("clienteId");

-- CreateIndex
CREATE INDEX "Fornecedor_cidade_idx" ON "Fornecedor"("cidade");

-- CreateIndex
CREATE INDEX "Fornecedor_uf_idx" ON "Fornecedor"("uf");

-- CreateIndex
CREATE INDEX "Fornecedor_ativo_idx" ON "Fornecedor"("ativo");

-- CreateIndex
CREATE UNIQUE INDEX "Fornecedor_clienteId_documento_key" ON "Fornecedor"("clienteId", "documento");

-- CreateIndex
CREATE INDEX "Colaborador_clienteId_idx" ON "Colaborador"("clienteId");

-- CreateIndex
CREATE INDEX "Colaborador_nome_idx" ON "Colaborador"("nome");

-- CreateIndex
CREATE INDEX "Colaborador_cargo_idx" ON "Colaborador"("cargo");

-- CreateIndex
CREATE INDEX "Colaborador_ativo_idx" ON "Colaborador"("ativo");

-- CreateIndex
CREATE UNIQUE INDEX "Colaborador_clienteId_cpf_key" ON "Colaborador"("clienteId", "cpf");

-- CreateIndex
CREATE INDEX "ContratoFirmado_clienteId_idx" ON "ContratoFirmado"("clienteId");

-- CreateIndex
CREATE INDEX "ContratoFirmado_dataAssinatura_idx" ON "ContratoFirmado"("dataAssinatura");

-- CreateIndex
CREATE INDEX "ContratoFirmado_ativo_idx" ON "ContratoFirmado"("ativo");

-- CreateIndex
CREATE UNIQUE INDEX "ContratoFirmado_clienteId_numero_credorDocumento_key" ON "ContratoFirmado"("clienteId", "numero", "credorDocumento");

-- CreateIndex
CREATE INDEX "BemCedido_clienteId_idx" ON "BemCedido"("clienteId");

-- CreateIndex
CREATE INDEX "BemCedido_tipo_idx" ON "BemCedido"("tipo");

-- CreateIndex
CREATE INDEX "BemCedido_ativo_idx" ON "BemCedido"("ativo");

-- CreateIndex
CREATE UNIQUE INDEX "BemCedido_clienteId_identificador_key" ON "BemCedido"("clienteId", "identificador");

-- CreateIndex
CREATE INDEX "ServidorCedidoCadastro_clienteId_idx" ON "ServidorCedidoCadastro"("clienteId");

-- CreateIndex
CREATE INDEX "ServidorCedidoCadastro_nome_idx" ON "ServidorCedidoCadastro"("nome");

-- CreateIndex
CREATE INDEX "ServidorCedidoCadastro_ativo_idx" ON "ServidorCedidoCadastro"("ativo");

-- CreateIndex
CREATE UNIQUE INDEX "ServidorCedidoCadastro_clienteId_cpf_key" ON "ServidorCedidoCadastro"("clienteId", "cpf");

-- CreateIndex
CREATE INDEX "GrupoUsuario_ativo_idx" ON "GrupoUsuario"("ativo");

-- CreateIndex
CREATE UNIQUE INDEX "GrupoUsuario_clienteId_nome_key" ON "GrupoUsuario"("clienteId", "nome");

-- CreateIndex
CREATE UNIQUE INDEX "Permissao_modulo_acao_key" ON "Permissao"("modulo", "acao");

-- CreateIndex
CREATE INDEX "EntidadeBeneficiaria_cidade_idx" ON "EntidadeBeneficiaria"("cidade");

-- CreateIndex
CREATE INDEX "EntidadeBeneficiaria_uf_idx" ON "EntidadeBeneficiaria"("uf");

-- CreateIndex
CREATE INDEX "EntidadeBeneficiaria_ativo_idx" ON "EntidadeBeneficiaria"("ativo");

-- CreateIndex
CREATE UNIQUE INDEX "EntidadeBeneficiaria_clienteId_cnpj_key" ON "EntidadeBeneficiaria"("clienteId", "cnpj");

-- CreateIndex
CREATE INDEX "MembroDiretoria_entidadeBeneficiariaId_idx" ON "MembroDiretoria"("entidadeBeneficiariaId");

-- CreateIndex
CREATE INDEX "AtaDiretoriaArquivo_entidadeBeneficiariaId_idx" ON "AtaDiretoriaArquivo"("entidadeBeneficiariaId");

-- CreateIndex
CREATE INDEX "MembroConselho_entidadeBeneficiariaId_idx" ON "MembroConselho"("entidadeBeneficiariaId");

-- CreateIndex
CREATE INDEX "MembroConselho_tipoConselho_idx" ON "MembroConselho"("tipoConselho");

-- CreateIndex
CREATE INDEX "DocumentoRegularidade_entidadeBeneficiariaId_idx" ON "DocumentoRegularidade"("entidadeBeneficiariaId");

-- CreateIndex
CREATE INDEX "DocumentoRegularidade_tipo_idx" ON "DocumentoRegularidade"("tipo");

-- CreateIndex
CREATE INDEX "Certidao_entidadeBeneficiariaId_idx" ON "Certidao"("entidadeBeneficiariaId");

-- CreateIndex
CREATE INDEX "Certidao_clienteId_idx" ON "Certidao"("clienteId");

-- CreateIndex
CREATE INDEX "Ajuste_entidadeBeneficiariaId_idx" ON "Ajuste"("entidadeBeneficiariaId");

-- CreateIndex
CREATE INDEX "Ajuste_tipoAjuste_idx" ON "Ajuste"("tipoAjuste");

-- CreateIndex
CREATE UNIQUE INDEX "Ajuste_clienteId_codigoAjuste_key" ON "Ajuste"("clienteId", "codigoAjuste");

-- CreateIndex
CREATE INDEX "TermoAditivo_ajusteId_idx" ON "TermoAditivo"("ajusteId");

-- CreateIndex
CREATE UNIQUE INDEX "Programa_ajusteId_nome_key" ON "Programa"("ajusteId", "nome");

-- CreateIndex
CREATE UNIQUE INDEX "Meta_programaId_codigoMeta_key" ON "Meta"("programaId", "codigoMeta");

-- CreateIndex
CREATE INDEX "MetaPeriodicidade_metaId_idx" ON "MetaPeriodicidade"("metaId");

-- CreateIndex
CREATE UNIQUE INDEX "MetaPeriodicidade_metaId_ano_periodo_key" ON "MetaPeriodicidade"("metaId", "ano", "periodo");

-- CreateIndex
CREATE INDEX "PlanoAplicacaoItem_ajusteId_idx" ON "PlanoAplicacaoItem"("ajusteId");

-- CreateIndex
CREATE INDEX "CronogramaDesembolsoItem_ajusteId_idx" ON "CronogramaDesembolsoItem"("ajusteId");

-- CreateIndex
CREATE INDEX "BemCedidoCadastro_ajusteId_idx" ON "BemCedidoCadastro"("ajusteId");

-- CreateIndex
CREATE UNIQUE INDEX "EmpenhoCadastro_ajusteId_numeroEmpenho_anoEmpenho_key" ON "EmpenhoCadastro"("ajusteId", "numeroEmpenho", "anoEmpenho");

-- CreateIndex
CREATE INDEX "PrestacaoContas_responsavelId_idx" ON "PrestacaoContas"("responsavelId");

-- CreateIndex
CREATE INDEX "PrestacaoContas_ajusteId_idx" ON "PrestacaoContas"("ajusteId");

-- CreateIndex
CREATE INDEX "PrestacaoContas_status_idx" ON "PrestacaoContas"("status");

-- CreateIndex
CREATE UNIQUE INDEX "AjustesSaldo_prestacaoId_key" ON "AjustesSaldo"("prestacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "DadosGeraisBeneficiaria_prestacaoId_key" ON "DadosGeraisBeneficiaria"("prestacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "ResponsaveisConcessor_prestacaoId_key" ON "ResponsaveisConcessor"("prestacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "DeclaracoesPrestacao_prestacaoId_key" ON "DeclaracoesPrestacao"("prestacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "ParecerConclusivo_prestacaoId_key" ON "ParecerConclusivo"("prestacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "Transparencia_prestacaoId_key" ON "Transparencia"("prestacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "DemonstracoesContabeis_prestacaoId_key" ON "DemonstracoesContabeis"("prestacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "PublicacaoParecerAta_prestacaoId_key" ON "PublicacaoParecerAta"("prestacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "PublicacaoRelatorioAtividades_prestacaoId_key" ON "PublicacaoRelatorioAtividades"("prestacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "PrestacaoContasEntidade_prestacaoId_key" ON "PrestacaoContasEntidade"("prestacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "RelatorioFinal_prestacaoId_key" ON "RelatorioFinal"("prestacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "RegulamentoCompras_prestacaoId_key" ON "RegulamentoCompras"("prestacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "ExtratoFisicoFinanceiro_prestacaoId_key" ON "ExtratoFisicoFinanceiro"("prestacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "TermoBensCedidos_prestacaoId_key" ON "TermoBensCedidos"("prestacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "RelacaoEmpregado_prestacaoId_cpf_dataAdmissao_key" ON "RelacaoEmpregado"("prestacaoId", "cpf", "dataAdmissao");

-- CreateIndex
CREATE INDEX "BemPrestacao_prestacaoId_idx" ON "BemPrestacao"("prestacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "Contrato_prestacaoId_numero_dataAssinatura_credorTipoDoc_cr_key" ON "Contrato"("prestacaoId", "numero", "dataAssinatura", "credorTipoDoc", "credorNumeroDoc");

-- CreateIndex
CREATE INDEX "DocumentoFiscal_clienteId_dataEmissao_idx" ON "DocumentoFiscal"("clienteId", "dataEmissao");

-- CreateIndex
CREATE INDEX "DocumentoFiscal_clienteId_buscaTexto_idx" ON "DocumentoFiscal"("clienteId", "buscaTexto");

-- CreateIndex
CREATE INDEX "DocumentoFiscal_ajusteId_idx" ON "DocumentoFiscal"("ajusteId");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentoFiscal_clienteId_numero_credorTipoDoc_credorNumero_key" ON "DocumentoFiscal"("clienteId", "numero", "credorTipoDoc", "credorNumeroDoc");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentoFiscal_prestacaoId_numero_credorTipoDoc_credorNume_key" ON "DocumentoFiscal"("prestacaoId", "numero", "credorTipoDoc", "credorNumeroDoc");

-- CreateIndex
CREATE INDEX "ContaBancaria_clienteId_idx" ON "ContaBancaria"("clienteId");

-- CreateIndex
CREATE INDEX "ContaBancaria_clienteId_buscaTexto_idx" ON "ContaBancaria"("clienteId", "buscaTexto");

-- CreateIndex
CREATE UNIQUE INDEX "ContaBancaria_clienteId_banco_agencia_conta_contaTipo_key" ON "ContaBancaria"("clienteId", "banco", "agencia", "conta", "contaTipo");

-- CreateIndex
CREATE INDEX "LancamentoExtrato_clienteId_data_idx" ON "LancamentoExtrato"("clienteId", "data");

-- CreateIndex
CREATE UNIQUE INDEX "LancamentoExtrato_clienteId_banco_agencia_conta_fitId_key" ON "LancamentoExtrato"("clienteId", "banco", "agencia", "conta", "fitId");

-- CreateIndex
CREATE INDEX "GuiaRecolhimento_clienteId_ano_mes_idx" ON "GuiaRecolhimento"("clienteId", "ano", "mes");

-- CreateIndex
CREATE INDEX "GuiaRecolhimento_clienteId_buscaTexto_idx" ON "GuiaRecolhimento"("clienteId", "buscaTexto");

-- CreateIndex
CREATE UNIQUE INDEX "GuiaRecolhimento_clienteId_tipo_ano_mes_key" ON "GuiaRecolhimento"("clienteId", "tipo", "ano", "mes");

-- CreateIndex
CREATE INDEX "Anexo_documentoFiscalId_idx" ON "Anexo"("documentoFiscalId");

-- CreateIndex
CREATE INDEX "Anexo_pagamentoId_idx" ON "Anexo"("pagamentoId");

-- CreateIndex
CREATE UNIQUE INDEX "RetencaoDocumentoFiscal_documentoFiscalId_tipo_key" ON "RetencaoDocumentoFiscal"("documentoFiscalId", "tipo");

-- CreateIndex
CREATE INDEX "PrestacaoDocumentoFiscal_documentoFiscalId_idx" ON "PrestacaoDocumentoFiscal"("documentoFiscalId");

-- CreateIndex
CREATE UNIQUE INDEX "PrestacaoDocumentoFiscal_prestacaoId_documentoFiscalId_key" ON "PrestacaoDocumentoFiscal"("prestacaoId", "documentoFiscalId");

-- CreateIndex
CREATE INDEX "Pagamento_documentoFiscalId_idx" ON "Pagamento"("documentoFiscalId");

-- CreateIndex
CREATE INDEX "Pagamento_prestacaoId_idx" ON "Pagamento"("prestacaoId");

-- CreateIndex
CREATE INDEX "Pagamento_clienteId_dataPagamento_idx" ON "Pagamento"("clienteId", "dataPagamento");

-- CreateIndex
CREATE INDEX "Pagamento_ajusteId_idx" ON "Pagamento"("ajusteId");

-- CreateIndex
CREATE UNIQUE INDEX "Disponibilidade_prestacaoId_banco_agencia_conta_contaTipo_key" ON "Disponibilidade"("prestacaoId", "banco", "agencia", "conta", "contaTipo");

-- CreateIndex
CREATE INDEX "Receita_prestacaoId_idx" ON "Receita"("prestacaoId");

-- CreateIndex
CREATE INDEX "Receita_clienteId_dataRepasse_idx" ON "Receita"("clienteId", "dataRepasse");

-- CreateIndex
CREATE INDEX "Receita_ajusteId_idx" ON "Receita"("ajusteId");

-- CreateIndex
CREATE UNIQUE INDEX "ServidorCedido_prestacaoId_cpf_dataInicialCessao_key" ON "ServidorCedido"("prestacaoId", "cpf", "dataInicialCessao");

-- CreateIndex
CREATE INDEX "Desconto_prestacaoId_idx" ON "Desconto"("prestacaoId");

-- CreateIndex
CREATE INDEX "Devolucao_prestacaoId_idx" ON "Devolucao"("prestacaoId");

-- CreateIndex
CREATE INDEX "Glosa_documentoFiscalId_idx" ON "Glosa"("documentoFiscalId");

-- CreateIndex
CREATE INDEX "Glosa_prestacaoId_idx" ON "Glosa"("prestacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "EmpenhoPrestacao_prestacaoId_numero_dataEmissao_key" ON "EmpenhoPrestacao"("prestacaoId", "numero", "dataEmissao");

-- CreateIndex
CREATE INDEX "RepassePrestacao_empenhoId_idx" ON "RepassePrestacao"("empenhoId");

-- CreateIndex
CREATE INDEX "RepassePrestacao_prestacaoId_idx" ON "RepassePrestacao"("prestacaoId");

-- CreateIndex
CREATE INDEX "RelatorioAtividadeMeta_prestacaoId_idx" ON "RelatorioAtividadeMeta"("prestacaoId");

-- CreateIndex
CREATE INDEX "Projeto_clienteId_idx" ON "Projeto"("clienteId");

-- CreateIndex
CREATE INDEX "Tarefa_responsavelId_idx" ON "Tarefa"("responsavelId");

-- CreateIndex
CREATE INDEX "Tarefa_clienteId_idx" ON "Tarefa"("clienteId");

-- CreateIndex
CREATE INDEX "Tarefa_projetoId_idx" ON "Tarefa"("projetoId");

-- CreateIndex
CREATE INDEX "Tarefa_ajusteId_idx" ON "Tarefa"("ajusteId");

-- CreateIndex
CREATE INDEX "Tarefa_compromissoId_idx" ON "Tarefa"("compromissoId");

-- CreateIndex
CREATE INDEX "Tarefa_prazoLegal_idx" ON "Tarefa"("prazoLegal");

-- CreateIndex
CREATE INDEX "Tarefa_status_idx" ON "Tarefa"("status");

-- CreateIndex
CREATE INDEX "Tarefa_origemAlerta_idx" ON "Tarefa"("origemAlerta");

-- CreateIndex
CREATE INDEX "Compromisso_clienteId_inicioEm_idx" ON "Compromisso"("clienteId", "inicioEm");

-- CreateIndex
CREATE INDEX "Compromisso_inicioEm_fimEm_idx" ON "Compromisso"("inicioEm", "fimEm");

-- CreateIndex
CREATE INDEX "Compromisso_ajusteId_idx" ON "Compromisso"("ajusteId");

-- CreateIndex
CREATE INDEX "Compromisso_responsavelId_idx" ON "Compromisso"("responsavelId");

-- CreateIndex
CREATE INDEX "Compromisso_status_idx" ON "Compromisso"("status");

-- CreateIndex
CREATE INDEX "Compromisso_criadoPor_idx" ON "Compromisso"("criadoPor");

-- CreateIndex
CREATE INDEX "CompromissoParticipante_usuarioId_idx" ON "CompromissoParticipante"("usuarioId");

-- CreateIndex
CREATE INDEX "CompromissoGrupo_grupoId_idx" ON "CompromissoGrupo"("grupoId");

-- CreateIndex
CREATE UNIQUE INDEX "CompromissoAlerta_compromissoId_minutosAntes_key" ON "CompromissoAlerta"("compromissoId", "minutosAntes");

-- CreateIndex
CREATE INDEX "Cbo_buscaTexto_idx" ON "Cbo"("buscaTexto");

-- CreateIndex
CREATE INDEX "ClassificacaoEconomica_buscaTexto_idx" ON "ClassificacaoEconomica"("buscaTexto");

-- CreateIndex
CREATE INDEX "EntidadeAudesp_buscaTexto_idx" ON "EntidadeAudesp"("buscaTexto");

-- CreateIndex
CREATE INDEX "RegistroAuditoria_clienteId_ocorridoEm_idx" ON "RegistroAuditoria"("clienteId", "ocorridoEm");

-- CreateIndex
CREATE INDEX "RegistroAuditoria_entidade_registroId_idx" ON "RegistroAuditoria"("entidade", "registroId");

-- CreateIndex
CREATE INDEX "RegistroAuditoria_ocorridoEm_idx" ON "RegistroAuditoria"("ocorridoEm");

-- CreateIndex
CREATE INDEX "RegistroAuditoria_usuarioId_idx" ON "RegistroAuditoria"("usuarioId");

-- CreateIndex
CREATE INDEX "Rateio_clienteId_idx" ON "Rateio"("clienteId");

-- CreateIndex
CREATE INDEX "Rateio_clienteId_vigenciaInicio_vigenciaFim_idx" ON "Rateio"("clienteId", "vigenciaInicio", "vigenciaFim");

-- CreateIndex
CREATE INDEX "Rateio_ativo_idx" ON "Rateio"("ativo");

-- CreateIndex
CREATE INDEX "RateioParticipante_ajusteId_idx" ON "RateioParticipante"("ajusteId");

-- CreateIndex
CREATE UNIQUE INDEX "RateioParticipante_rateioId_ajusteId_key" ON "RateioParticipante"("rateioId", "ajusteId");

-- CreateIndex
CREATE INDEX "AjusteFonteRecurso_ajusteId_idx" ON "AjusteFonteRecurso"("ajusteId");

-- CreateIndex
CREATE UNIQUE INDEX "AjusteFonteRecurso_ajusteId_fonteRecursoTipo_key" ON "AjusteFonteRecurso"("ajusteId", "fonteRecursoTipo");

-- CreateIndex
CREATE INDEX "AjusteContaBancaria_ajusteId_idx" ON "AjusteContaBancaria"("ajusteId");

-- CreateIndex
CREATE INDEX "AjusteContaBancaria_contaBancariaId_idx" ON "AjusteContaBancaria"("contaBancariaId");

-- CreateIndex
CREATE UNIQUE INDEX "AjusteContaBancaria_ajusteId_banco_agencia_conta_contaTipo_key" ON "AjusteContaBancaria"("ajusteId", "banco", "agencia", "conta", "contaTipo");

-- CreateIndex
CREATE INDEX "SessaoAcesso_clienteId_logonEm_idx" ON "SessaoAcesso"("clienteId", "logonEm");

-- CreateIndex
CREATE INDEX "SessaoAcesso_usuarioId_logonEm_idx" ON "SessaoAcesso"("usuarioId", "logonEm");

-- CreateIndex
CREATE INDEX "NotaRapida_usuarioId_atualizadoEm_idx" ON "NotaRapida"("usuarioId", "atualizadoEm");

-- CreateIndex
CREATE UNIQUE INDEX "NegativaAjuste_clienteId_ano_periodo_tipoAjuste_key" ON "NegativaAjuste"("clienteId", "ano", "periodo", "tipoAjuste");

-- CreateIndex
CREATE INDEX "PrestacaoEnvio_prestacaoId_criadoEm_idx" ON "PrestacaoEnvio"("prestacaoId", "criadoEm");

-- AddForeignKey
ALTER TABLE "Usuario" ADD CONSTRAINT "Usuario_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Usuario" ADD CONSTRAINT "Usuario_grupoUsuarioId_fkey" FOREIGN KEY ("grupoUsuarioId") REFERENCES "GrupoUsuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Empresa" ADD CONSTRAINT "Empresa_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fornecedor" ADD CONSTRAINT "Fornecedor_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Colaborador" ADD CONSTRAINT "Colaborador_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContratoFirmado" ADD CONSTRAINT "ContratoFirmado_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BemCedido" ADD CONSTRAINT "BemCedido_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServidorCedidoCadastro" ADD CONSTRAINT "ServidorCedidoCadastro_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GrupoUsuario" ADD CONSTRAINT "GrupoUsuario_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GrupoUsuarioPermissao" ADD CONSTRAINT "GrupoUsuarioPermissao_grupoId_fkey" FOREIGN KEY ("grupoId") REFERENCES "GrupoUsuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GrupoUsuarioPermissao" ADD CONSTRAINT "GrupoUsuarioPermissao_permissaoId_fkey" FOREIGN KEY ("permissaoId") REFERENCES "Permissao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EntidadeBeneficiaria" ADD CONSTRAINT "EntidadeBeneficiaria_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembroDiretoria" ADD CONSTRAINT "MembroDiretoria_entidadeBeneficiariaId_fkey" FOREIGN KEY ("entidadeBeneficiariaId") REFERENCES "EntidadeBeneficiaria"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AtaDiretoriaArquivo" ADD CONSTRAINT "AtaDiretoriaArquivo_entidadeBeneficiariaId_fkey" FOREIGN KEY ("entidadeBeneficiariaId") REFERENCES "EntidadeBeneficiaria"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembroConselho" ADD CONSTRAINT "MembroConselho_entidadeBeneficiariaId_fkey" FOREIGN KEY ("entidadeBeneficiariaId") REFERENCES "EntidadeBeneficiaria"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoRegularidade" ADD CONSTRAINT "DocumentoRegularidade_entidadeBeneficiariaId_fkey" FOREIGN KEY ("entidadeBeneficiariaId") REFERENCES "EntidadeBeneficiaria"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Certidao" ADD CONSTRAINT "Certidao_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Certidao" ADD CONSTRAINT "Certidao_entidadeBeneficiariaId_fkey" FOREIGN KEY ("entidadeBeneficiariaId") REFERENCES "EntidadeBeneficiaria"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ajuste" ADD CONSTRAINT "Ajuste_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ajuste" ADD CONSTRAINT "Ajuste_entidadeBeneficiariaId_fkey" FOREIGN KEY ("entidadeBeneficiariaId") REFERENCES "EntidadeBeneficiaria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TermoAditivo" ADD CONSTRAINT "TermoAditivo_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Programa" ADD CONSTRAINT "Programa_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Meta" ADD CONSTRAINT "Meta_programaId_fkey" FOREIGN KEY ("programaId") REFERENCES "Programa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetaPeriodicidade" ADD CONSTRAINT "MetaPeriodicidade_metaId_fkey" FOREIGN KEY ("metaId") REFERENCES "Meta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoAplicacaoItem" ADD CONSTRAINT "PlanoAplicacaoItem_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoAplicacaoItem" ADD CONSTRAINT "PlanoAplicacaoItem_termoAditivoId_fkey" FOREIGN KEY ("termoAditivoId") REFERENCES "TermoAditivo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CronogramaDesembolsoItem" ADD CONSTRAINT "CronogramaDesembolsoItem_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CronogramaDesembolsoItem" ADD CONSTRAINT "CronogramaDesembolsoItem_termoAditivoId_fkey" FOREIGN KEY ("termoAditivoId") REFERENCES "TermoAditivo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BemCedidoCadastro" ADD CONSTRAINT "BemCedidoCadastro_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmpenhoCadastro" ADD CONSTRAINT "EmpenhoCadastro_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrestacaoContas" ADD CONSTRAINT "PrestacaoContas_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrestacaoContas" ADD CONSTRAINT "PrestacaoContas_responsavelId_fkey" FOREIGN KEY ("responsavelId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AjustesSaldo" ADD CONSTRAINT "AjustesSaldo_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DadosGeraisBeneficiaria" ADD CONSTRAINT "DadosGeraisBeneficiaria_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResponsaveisConcessor" ADD CONSTRAINT "ResponsaveisConcessor_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeclaracoesPrestacao" ADD CONSTRAINT "DeclaracoesPrestacao_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParecerConclusivo" ADD CONSTRAINT "ParecerConclusivo_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transparencia" ADD CONSTRAINT "Transparencia_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemonstracoesContabeis" ADD CONSTRAINT "DemonstracoesContabeis_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicacaoParecerAta" ADD CONSTRAINT "PublicacaoParecerAta_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicacaoRelatorioAtividades" ADD CONSTRAINT "PublicacaoRelatorioAtividades_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrestacaoContasEntidade" ADD CONSTRAINT "PrestacaoContasEntidade_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RelatorioFinal" ADD CONSTRAINT "RelatorioFinal_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegulamentoCompras" ADD CONSTRAINT "RegulamentoCompras_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtratoFisicoFinanceiro" ADD CONSTRAINT "ExtratoFisicoFinanceiro_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TermoBensCedidos" ADD CONSTRAINT "TermoBensCedidos_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RelacaoEmpregado" ADD CONSTRAINT "RelacaoEmpregado_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BemPrestacao" ADD CONSTRAINT "BemPrestacao_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contrato" ADD CONSTRAINT "Contrato_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoFiscal" ADD CONSTRAINT "DocumentoFiscal_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoFiscal" ADD CONSTRAINT "DocumentoFiscal_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoFiscal" ADD CONSTRAINT "DocumentoFiscal_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoFiscal" ADD CONSTRAINT "DocumentoFiscal_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "Contrato"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoFiscal" ADD CONSTRAINT "DocumentoFiscal_contratoFirmadoId_fkey" FOREIGN KEY ("contratoFirmadoId") REFERENCES "ContratoFirmado"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoFiscal" ADD CONSTRAINT "DocumentoFiscal_rateioId_fkey" FOREIGN KEY ("rateioId") REFERENCES "Rateio"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContaBancaria" ADD CONSTRAINT "ContaBancaria_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LancamentoExtrato" ADD CONSTRAINT "LancamentoExtrato_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LancamentoExtrato" ADD CONSTRAINT "LancamentoExtrato_pagamentoId_fkey" FOREIGN KEY ("pagamentoId") REFERENCES "Pagamento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LancamentoExtrato" ADD CONSTRAINT "LancamentoExtrato_receitaId_fkey" FOREIGN KEY ("receitaId") REFERENCES "Receita"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuiaRecolhimento" ADD CONSTRAINT "GuiaRecolhimento_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Anexo" ADD CONSTRAINT "Anexo_documentoFiscalId_fkey" FOREIGN KEY ("documentoFiscalId") REFERENCES "DocumentoFiscal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Anexo" ADD CONSTRAINT "Anexo_pagamentoId_fkey" FOREIGN KEY ("pagamentoId") REFERENCES "Pagamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetencaoDocumentoFiscal" ADD CONSTRAINT "RetencaoDocumentoFiscal_documentoFiscalId_fkey" FOREIGN KEY ("documentoFiscalId") REFERENCES "DocumentoFiscal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrestacaoDocumentoFiscal" ADD CONSTRAINT "PrestacaoDocumentoFiscal_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrestacaoDocumentoFiscal" ADD CONSTRAINT "PrestacaoDocumentoFiscal_documentoFiscalId_fkey" FOREIGN KEY ("documentoFiscalId") REFERENCES "DocumentoFiscal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrestacaoDocumentoFiscal" ADD CONSTRAINT "PrestacaoDocumentoFiscal_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "Contrato"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pagamento" ADD CONSTRAINT "Pagamento_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pagamento" ADD CONSTRAINT "Pagamento_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pagamento" ADD CONSTRAINT "Pagamento_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pagamento" ADD CONSTRAINT "Pagamento_documentoFiscalId_fkey" FOREIGN KEY ("documentoFiscalId") REFERENCES "DocumentoFiscal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Disponibilidade" ADD CONSTRAINT "Disponibilidade_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receita" ADD CONSTRAINT "Receita_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receita" ADD CONSTRAINT "Receita_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receita" ADD CONSTRAINT "Receita_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receita" ADD CONSTRAINT "Receita_contaBancariaId_fkey" FOREIGN KEY ("contaBancariaId") REFERENCES "ContaBancaria"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServidorCedido" ADD CONSTRAINT "ServidorCedido_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Desconto" ADD CONSTRAINT "Desconto_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Devolucao" ADD CONSTRAINT "Devolucao_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Glosa" ADD CONSTRAINT "Glosa_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Glosa" ADD CONSTRAINT "Glosa_documentoFiscalId_fkey" FOREIGN KEY ("documentoFiscalId") REFERENCES "DocumentoFiscal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmpenhoPrestacao" ADD CONSTRAINT "EmpenhoPrestacao_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepassePrestacao" ADD CONSTRAINT "RepassePrestacao_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepassePrestacao" ADD CONSTRAINT "RepassePrestacao_empenhoId_fkey" FOREIGN KEY ("empenhoId") REFERENCES "EmpenhoPrestacao"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RelatorioAtividadeMeta" ADD CONSTRAINT "RelatorioAtividadeMeta_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Projeto" ADD CONSTRAINT "Projeto_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Projeto" ADD CONSTRAINT "Projeto_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tarefa" ADD CONSTRAINT "Tarefa_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tarefa" ADD CONSTRAINT "Tarefa_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "Projeto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tarefa" ADD CONSTRAINT "Tarefa_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tarefa" ADD CONSTRAINT "Tarefa_compromissoId_fkey" FOREIGN KEY ("compromissoId") REFERENCES "Compromisso"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tarefa" ADD CONSTRAINT "Tarefa_responsavelId_fkey" FOREIGN KEY ("responsavelId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Compromisso" ADD CONSTRAINT "Compromisso_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Compromisso" ADD CONSTRAINT "Compromisso_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Compromisso" ADD CONSTRAINT "Compromisso_responsavelId_fkey" FOREIGN KEY ("responsavelId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompromissoParticipante" ADD CONSTRAINT "CompromissoParticipante_compromissoId_fkey" FOREIGN KEY ("compromissoId") REFERENCES "Compromisso"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompromissoParticipante" ADD CONSTRAINT "CompromissoParticipante_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompromissoGrupo" ADD CONSTRAINT "CompromissoGrupo_compromissoId_fkey" FOREIGN KEY ("compromissoId") REFERENCES "Compromisso"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompromissoGrupo" ADD CONSTRAINT "CompromissoGrupo_grupoId_fkey" FOREIGN KEY ("grupoId") REFERENCES "GrupoUsuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompromissoAlerta" ADD CONSTRAINT "CompromissoAlerta_compromissoId_fkey" FOREIGN KEY ("compromissoId") REFERENCES "Compromisso"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rateio" ADD CONSTRAINT "Rateio_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RateioParticipante" ADD CONSTRAINT "RateioParticipante_rateioId_fkey" FOREIGN KEY ("rateioId") REFERENCES "Rateio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RateioParticipante" ADD CONSTRAINT "RateioParticipante_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AjusteFonteRecurso" ADD CONSTRAINT "AjusteFonteRecurso_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AjusteContaBancaria" ADD CONSTRAINT "AjusteContaBancaria_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AjusteContaBancaria" ADD CONSTRAINT "AjusteContaBancaria_contaBancariaId_fkey" FOREIGN KEY ("contaBancariaId") REFERENCES "ContaBancaria"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotaRapida" ADD CONSTRAINT "NotaRapida_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NegativaAjuste" ADD CONSTRAINT "NegativaAjuste_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrestacaoEnvio" ADD CONSTRAINT "PrestacaoEnvio_prestacaoId_fkey" FOREIGN KEY ("prestacaoId") REFERENCES "PrestacaoContas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

