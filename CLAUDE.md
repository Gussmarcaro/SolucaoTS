# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## O que é este projeto

**Solução TS** é um SaaS multi-tenant para órgãos públicos de SP (Prefeituras, Câmaras, Autarquias, Fundações, Consórcios) prestarem contas de repasses ao **Terceiro Setor** exigidas pelo **TCESP — Audesp Fase V**. Além de montar/transmitir os artefatos ao Tribunal, tem um módulo de Workflow para controlar prazos legais.

O idioma do domínio e do código é **português** (nomes de entidades, campos e enums seguem a nomenclatura do TCESP).

## Estado atual do repositório

Backend e frontend **existem e rodam** (deploy: API no Render, front na Vercel). Já entregues: os cadastros (grid+form+CRUD), o dossiê do Ajuste com as 3 importações de CSV, e a **Prestação de Contas completa** — todos os blocos do manual v1.19, montador do `documentoJSON`, validações espelhadas no core e o adapter de transmissão ao Audesp (estruturado, **ainda não testado contra o piloto real**).

- `Documentação/` — manuais oficiais do TCESP, tabelas de domínio, arquivos de exemplo (CSV/JSON) e a síntese de regras.
- `backend/` — Express + Prisma em Clean Architecture · `frontend/` — React + Vite + Tailwind.

O cadastro de **Empresas** está **suspenso** (11/08/2026): saiu do menu em `navigation.ts`, mas a rota `/empresas`, a página e a API continuam registradas para o retorno custar uma linha. **Alterações em lote nos cadastros** (padrão de grade, máscaras, rótulos, validações comuns) **devem pular Empresas.**

O **usuário do sistema é sempre pessoa física**: `Usuario.documento` é CPF, sem `documentoTipo`. Fornecedor, Contrato e DocumentoFiscal continuam aceitando PF ou PJ — é lá que vive o enum `TipoDocumento`.

Checagem automatizada em duas camadas: os scripts **`verificar:*`** (regras puras, sem banco) e **`npm test`** (integração com Postgres, hoje cobrindo o isolamento multi-tenant). Ver "Comandos". Antes de assumir que um comando existe, confira o `package.json` correspondente.

## Leitura obrigatória antes de codar o domínio

- **`REGRAS_DESENVOLVIMENTO.md`** — convenções e padrões obrigatórios de código (arquitetura, Prisma, validações, parsers, multi-tenant, testes). Siga-o em todo o código.
- **`Documentação/REGRAS_NEGOCIO_FASE_V.md`** — síntese das regras de negócio da Fase V (fluxo, API REST do TCESP, prazos, os ~30 blocos da prestação de contas com a regra-chave de cada um, validações transversais). É a referência canônica; **consulte antes** de implementar qualquer validação ou bloco.
- **`Documentação/FORMACAO_TCESP_2026_TERCEIRO_SETOR.md`** — síntese da formação do TCESP (o dia inteiro, nos nove módulos). É **orientação e jurisprudência**, não norma: onde divergir da lei ou do manual, vale a norma. Traz o que o manual não traz — o nível de detalhamento de custo que o Tribunal exige (TC-019.869/2025), as condições para aceitar o rateio administrativo, e os erros de redação de meta que ele reprova.
- `Documentação/Prompt Finalizado.docx` — documento de arquitetura original (visão de stack e camadas). **Atenção:** seu modelo de dados é simplificado demais (só `Convenio`/`Empenho`) e foi superado pelo `schema.prisma`.
- `Documentação/empenho_schema.json` — JSON Schema de um bloco (empenho). Lembrar que a prestação de contas real tem muitos outros blocos.
- Arquivos `*.csv` de exemplo — formatos de importação (ver "Parsers de CSV" abaixo).

**`RESTAURACAO.md`** não é leitura para codar — é o procedimento de voltar o banco a partir de um backup, escrito para ser seguido sob pressão. Os passos foram executados de verdade em 21/09/2026, com o anexo baixado do Gmail: decifrou, restaurou 75 tabelas sem erro e a aplicação subiu contra a cópia. Contém as armadilhas que aparecerem no caminho — `DROP SCHEMA public` recusado por falta de propriedade do schema, `ON_ERROR_STOP=1` sem o qual o `psql` engole erros e restaura pela metade, e o `pkill -f "tsx src/server.ts"` que derruba a API de produção junto.

## Arquitetura

**Clean Architecture + Hexagonal (Ports & Adapters).** Motivo: as normativas do TCESP mudam por comunicado com frequência, então o núcleo (Domínio + Casos de Uso) fica **agnóstico** a framework/DB/UI, e integrações (API do TCE, leitura de CSV) entram como Adapters plugáveis.

Stack alvo:
- **Backend:** Node.js + Express + TypeScript, ORM **Prisma**, **PostgreSQL**.
  Camadas: `core/` (entidades: audesp, workflow) → `application/` (use cases, DTOs, ports/interfaces) → `infrastructure/` (implementações de DB, parsers, provedores externos) → `presentation/` (controllers, rotas, middlewares) → `shared/`.
- **Frontend:** React + Tailwind + TypeScript, Axios. Tema claro/escuro via `useTheme` (Context + localStorage + classe `dark` do Tailwind).

Regra de dependência: `presentation` e `infrastructure` dependem de `application`/`core`; **nunca** o inverso. Repositórios são definidos como interfaces (ports) em `application` e implementados com Prisma em `infrastructure`.

## Modelo de domínio (o "big picture")

Definido em `backend/prisma/schema.prisma`. Dois módulos Audesp em sequência + segurança + workflow:

1. **Cadastro de Ajuste** — `Ajuste` é a entidade **central** (não `Convenio`), com `tipoAjuste` entre 5 valores (Contrato de Gestão, Convênio, Termo de Colaboração, Termo de Fomento, Termo de Parceria). Agrega `TermoAditivo`, `Certidao`, `EntidadeBeneficiaria`, `Programa`/`Meta`, `PlanoAplicacaoItem`, `CronogramaDesembolsoItem`, `BemCedidoCadastro`, `EmpenhoCadastro`.
2. **Prestação de Contas** — `PrestacaoContas` (filha de `Ajuste`) é a raiz de ~15 blocos filhos (empregados, bens, contratos, documentos fiscais, pagamentos, disponibilidades, receitas, servidores cedidos, descontos, devoluções, glosas, empenhos, repasses, relatório de atividades). **Este módulo não tem tela no TCESP: é transmitido só via API REST** montando um documento JSON.
3. **Segurança** — `Cliente` (órgão) → `Usuario`; RBAC via `GrupoUsuario` / `Permissao` (`modulo` + `acao`).
4. **Workflow** — `Compromisso` (agenda: evento com data/hora e registro do que foi tratado) e `Tarefa` (`prazoLegal`, `prioridade`, `status`), ligada opcionalmente a um `Ajuste` e ao alerta do sino que a originou (`origemAlerta`). `Projeto` existe no schema e ainda não é usado — ver "Fiscalização | Monitoramento".

Convenções do schema: PKs `uuid`, dinheiro `Decimal(15,2)`, datas `@db.Date`. As **regras de unicidade dos manuais viraram `@@unique` compostos** (ex.: documento fiscal único por `numero+credor`, empenho por `numero+dataEmissao`, empregado por `cpf+dataAdmissao`) — preserve-as ao evoluir o schema.

## Integração com a API do TCESP (Prestação de Contas)

Adapter na camada `infrastructure`. Fluxo: `POST /login` (header `x-authorization: usuario:senha`) → token Bearer → envio multipart no path do tipo de ajuste (campo `documentoJSON`) → retorna protocolo → `GET /f5/consulta` para o status. Estados: `Armazenado` (aceito), `Rejeitado` (com inconformidades), `Substituído`, `Excluído`.
- Produção: `https://audesp.tce.sp.gov.br` · Piloto: `https://audesp-piloto.tce.sp.gov.br` (ambientes **não** se comunicam).
- Validação em duas camadas: **JSON Schema** no envio + **regras de negócio** após recepção. Espelhe as regras de negócio no `core` para falhar cedo, antes de transmitir.

## Parsers de CSV

Três importações (`PlanoAplicacaoItem`, `CronogramaDesembolsoItem`, `BemCedidoCadastro`) leem CSVs cujos exemplos estão em `Documentação/`. Os parsers (em `infrastructure/parsers`) **precisam** tratar:
- separador `;` e encoding **Latin-1/Windows-1252** (converter para UTF-8, senão acentos das rubricas quebram);
- mês por **nome** ou **número** (normalizar para 1–12);
- valores em **padrão brasileiro** (`1.522.632,45`);
- **linhas duplicadas** (deduplicar/somar conforme o bloco).

### São dois formatos, não um — e o segundo é o que o usuário tem na mão

Os exemplos de `Documentação/` são campos soltos, sem cabeçalho. Mas o arquivo que o usuário realmente usa é a **exportação do próprio AUDESP**, e ela é outra coisa: traz cabeçalho, **todo campo entre aspas** e a descrição ocupando **várias linhas dentro do campo**.

O leitor quebrava por `\n` e por `;`, então aquele arquivo era recusado **por inteiro** — *158 linhas, 158 ignoradas*, com "ano inválido (`"2026"`)" repetido linha a linha. O arquivo estava certo.

- **`registrosCsv` (em `shared/csv.ts`) lê CSV de verdade**: aspas por campo, `""` como aspa literal, separador e quebra de linha **dentro** do campo. Um só leitor para os três importadores — o defeito era o mesmo nos três, e consertar um deixaria os outros esperando o próximo usuário.
- **O número do registro é o número da linha na planilha.** Um campo de nove linhas é uma linha só no Excel, e é assim que ele é contado: a mensagem de erro precisa apontar para a linha que o usuário acha.
- **A compatibilidade que parece estranha:** o exemplo de cronograma do TCESP vem com a **linha inteira** entre aspas (`"2024;ABRIL;5656"`), o que pela regra do CSV é um campo só. Como nenhum formato nosso tem uma coluna só, registro único que ainda contenha o separador é reaberto.
- **Cabeçalho é detectado, não exigido** (`pareceCabecalho`): pergunta-se às colunas que **têm de ser número** — se nenhuma é, aquela linha descreve o arquivo. Vale só para o **primeiro** registro; no meio do arquivo, linha assim é erro de verdade.
- **O encoding passou a ser descoberto** (`textoDeCsv`). Os três controllers liam o buffer **sempre em latin1**, porque o CSV do TCESP é Windows-1252 — mas a exportação do AUDESP é UTF-8, e lida como latin1 "VALE ALIMENTAÇÃO" vira "VALE ALIMENTAÃÃO": a importação **funciona**, grava tudo, sem erro nenhum, com a rubrica corrompida. Pior que recusar. A decisão é por tentativa: sequência UTF-8 inválida vira U+FFFD, então o arquivo latin1 se denuncia sozinho.
- Coberto por **`tests/csv.test.ts`** (27 checagens, **sem banco**). Conferido contra o arquivo real: 62 registros, 61 itens, zero erros, e o total fecha em **R$ 360.000,00** — exatamente o valor global do ajuste, atravessando 2026 e 2027.

## Tabelas de domínio oficiais

Códigos publicados pelo TCESP/MTE, carregados no banco por seed e **somente lidos** pela aplicação. Inventar código causa rejeição no envio, então os formulários selecionam da tabela em vez de aceitar digitação livre (`BuscaCbo` / `BuscaClassificacao` no front, rotas `/dominios` no back).

| Tabela | Model | Fonte em `Documentação/` |
|---|---|---|
| CBO 2002 (campo `cbo`) | `Cbo` | `cbo2002-ocupacao.csv` |
| Classificação econômica da despesa (campo `classificacao_economica_tipo`) | `ClassificacaoEconomica` | `TABELA-NATUREZA-DA-DESPESA-<ano>.xlsx`, aba `ND <ano>` |
| Categoria econômica / grupo / modalidade / elemento | `ComponenteDespesa` | mesmas abas auxiliares do xlsx |
| Entidades do Audesp (descritor: `municipio` + `entidade`) | `EntidadeAudesp` | `codigos_audesp_-_municipios_e_entidades_-<data>.xlsx` + `Fase_V_entidades.pdf` |

Fluxo: `npm run dominios:gerar` lê as publicações originais e escreve NDJSON **versionado** em `backend/prisma/seeds/data/`; `npm run dominios:seed` (ou o startup da API, se as tabelas estiverem vazias) carrega no banco. O leitor de .xlsx é próprio (`infrastructure/parsers/xlsx.ts`, ZIP via `zlib.inflateRaw`) — sem dependência externa.

**Entidades do Audesp** (`BuscaDominio` no cadastro do Órgão Concessor). O par (`codigoMunicipio`, `codigoEntidade`) identifica o órgão no descritor de **todo** documento transmitido, e errá-lo recusa o envio inteiro. Os dois números não são dedutíveis: não são o código IBGE, não saem do CNPJ, e **não há regra por tipo de órgão** — a prefeitura e a câmara ocupam os códigos 1 e 2 do município, mas em 25 dos 644 municípios a ordem é invertida (Araçatuba: câmara 1, prefeitura 2). São 645 códigos de município e 3.320 entidades; a capital não tem prefeitura na tabela porque é jurisdicionada ao **TCM-SP**.

O gerador cruza duas publicações porque nenhuma basta: a planilha de códigos (página do Coletor) tem os números e nada mais; a lista da Fase V (`Fase_V_entidades.pdf`, página de Manuais) tem o **tipo de órgão** e a **periodicidade da Declaração Negativa** e nenhum código. Onde o cruzamento falha, o tipo sai do nome — mas só por três regras que a geração **confere contra a lista oficial a cada execução e que falham a geração se divergirem** (prefeitura → Quadrimestral, câmara → Anual, consórcio → Anual; conferidas em 609/612/91 casos na edição de 2026). Padrões tentadores como "SAAE", "previdência", "fundação" e "S.A." ficaram de fora por não serem puros: entidade sem tipo é melhor do que periodicidade errada, que é prazo de entrega errado. `npm run verificar:entidades` confere a carga sem banco.

O cadastro **avisa, não impede**: par fora da tabela mostra alerta, porque a tabela é uma edição datada e entidade nova ainda não aparece nela.

A classificação econômica vale **por exercício e por esfera do ente** (E/M/C): o exercício do empenho é o ano da **emissão**, não o da prestação (§17 #2). `MontarPrestacaoUseCase` confronta CBO e classificação com as tabelas e transforma código inexistente em **erro bloqueante** antes de transmitir.

### JSON Schema oficial (v1.14) — fonte canônica

`backend/src/infrastructure/tcesp/schemas/` guarda os schemas oficiais do Audesp (os 5 tipos de ajuste + Declaração Negativa), publicados em *"AUDESP - Repasses ao Terceiro Setor - JSON/Schemas"*. Eles são a **validação estrutural que o TCESP aplica no envio** — documento fora do schema é rejeitado antes das regras de negócio. Duas consequências:

1. **As tabelas de domínio são geradas deles.** `npm run dominios:fase-v` lê os schemas e reescreve `frontend/src/lib/dominiosFaseV.ts` (códigos + rótulos, dos `examples`) e `backend/src/core/dominio/tabelasFaseV.ts` (só os códigos). **Os dois são gerados — não edite à mão.** Cobre `categoria_despesas_tipo` (88), `fonte_recurso_tipo` (16), `banco` (400), `estado_emissor`, `natureza_contratacao`, `criterio_selecao`, `onus_pagamento`, `conta_tipo`, `valor_tipo`, `vigencia_tipo`, `tipo_documento_bancario`. Código fora delas é **erro bloqueante** (`validarDominios.ts`).
2. **O documento montado é validado localmente** por `AjvValidadorSchema` antes de transmitir, com o caminho exato do campo. Cuidados do adapter: os schemas declaram `$schema` como `https://…/draft-07/schema` (sem `#`), que o Ajv não resolve — registramos o meta-schema sob esse `$id`; e é preciso `multipleOfPrecision: 2`, senão `multipleOf: 0.01` reprova valores como `4.56` por ponto flutuante. Falha ao compilar **não** bloqueia o envio, mas vira aviso explícito — validação que não roda não pode passar por documento válido.

3. **`npm run verificar:montador` é a rede de proteção.** Monta um `DadosMontagem` sintético com todos os blocos preenchidos, roda o montador e valida com o Ajv nos 5 tipos de ajuste; depois quebra o documento de 15 formas diferentes e confere que cada regra de negócio barra. Não precisa de banco. **Rode sempre que mexer no montador ou em `validarPrestacao`** — foi ele que revelou `saldo_fundo_fixo` e `empresas_pertencentes` faltando.

Ao atualizar de versão: substitua os `.json`, ajuste `VERSAO_SCHEMA` em `schemas/index.ts`, rode `npm run dominios:fase-v`, o `verificar:montador` e o typecheck dos dois projetos.

**Campos obrigatórios fáceis de esquecer** (o `limpo()` do montador remove nulos, então um campo não preenchido some do JSON e vira rejeição): `disponibilidades.saldo_fundo_fixo`; em `repasses`, o `tipo_documento_bancario`, `numero_documento`, `banco`, `agencia` e `conta`; em `declaracoes.empresas_pertencentes`, **os dois** campos (CNPJ da empresa **e** CPF do dirigente). Identificações de certidão têm formato fixo `^[0-9]{10}$`.

### XSDs das Tabelas Auxiliares (Fase I/II/III) — quase nada serve aqui

`Documentação/Tabelas Auxiliares/` traz XSDs do Audesp **contábil/orçamentário**, não da Fase V. Praticamente tudo ali está fora do nosso escopo (classificação de receita, plano de contas detalhado, funções e subfunções de governo, tipos de licitação/convênio). Duas observações que importam:

- **`ClassificacaoDespesaExecutiva_t`** (XSD 2024) é a **classificação econômica do exercício 2024**, e **já está carregada**: 1.451 dos 1.458 códigos (sete não têm nome no comentário, e código sem nome não serve à tela nem à busca). O motivo de carregá-la é a §17 #2 — empenho emitido antes do período é aceito na *primeira* prestação do ajuste, então a de 2025 pode conter empenho de 2024, e sem o exercício carregado `codigosInexistentes` se calava sobre ele.
  - **O XSD dá menos que a planilha**, e o que falta fica explícito: os componentes (categoria, grupo, modalidade, elemento, subelemento) são **derivados do próprio código** — é assim que ele é formado; `escrituracao` e `situacao` ficam nulas; `entes` fica `EMC`, o valor permissivo. Nenhum dos três entra na validação de existência, que compara **exercício + código** — inventar um recorte mais estreito criaria risco de bloqueio sem ganho.
  - **Um arquivo por exercício** (`classificacao-economica-<ano>.ndjson`), com o ano lido do **nome do arquivo**. Exercício novo passou a ser um arquivo novo: o gerador escreve, o seed encontra, e nenhum código muda.
  - **`seedDominiosSeVazio` compara o conjunto de exercícios**, não a contagem de um ano. Enquanto conferia só 2025, acrescentar um ano à pasta não bastava: no ambiente que já o tinha, o seed saía cedo e o arquivo novo nunca entrava — defeito silencioso, porque a tabela existe e a tela funciona.
- **`CodigoFonteRecursos_t` tem 17 valores, incluindo `19 = RECURSOS EXTRA-ORÇAMENTÁRIOS`. NÃO adicione o 19** à tabela da Fase V: ele não existe no schema v1.14 e seria rejeitado. Os outros 16 batem exatamente com os nossos.

Esse cruzamento também confirmou que a extração da ND 2025 está fiel: 1717 linhas na planilha, 1709 carregadas, e as 8 de diferença são exatamente as marcadas como EXCLUSÃO.

Armadilhas já verificadas: a spec em PDF (v1.1) está **defasada** — `categoria_despesas_tipo` foi renumerada por inteiro entre a v1.1 e a v1.14, então código capturado por aquela lista está errado. A planilha da STN ("Fonte ou Destinação de Recursos") é a tabela **nacional** e não corresponde ao `fonte_recurso_tipo` do TCESP. E o PDF erra ao dizer "3 – Outros" em `tipo_documento_bancario`: o schema define `2 = Outros` e `3 = Cheque`.

## Log estruturado (`shared/log.ts`)

Uma linha JSON por requisição, no stdout — que toda hospedagem já captura, sem nada a instalar ou manter no ar.

```json
{"t":"…","nivel":"erro","evento":"requisicao","req":"a3f9","metodo":"POST",
 "rota":"/api/prestacoes/:id/transmitir","status":500,"ms":1840,"usuario":"…","orgao":"…"}
```

- **`orgao` é o campo que justifica tudo isso.** Num sistema multi-tenant, é a diferença entre saber que algo falhou e saber *para quem* falhou. A linha sai no `finish` da resposta justamente porque o órgão só existe depois de o `autenticar` ler o token.
- **Não é a trilha de auditoria.** A auditoria responde "quem alterou este fornecedor" para o órgão e o Tribunal, e guarda para sempre; isto responde "por que a requisição das 14h32 falhou" para quem opera, e pode ser descartado em semanas. A auditoria **não** registra requisição que falhou — se a gravação estourou não há alteração a registrar, e é justo esse o caso a investigar.
- **`AppError` não vira linha de erro.** Senha errada e dado inválido são uso normal; a linha da requisição já marca o 4xx como `aviso`. Só o inesperado (5xx) gera `erro-inesperado`, com o stack recortado em 6 linhas.
- **O id da requisição volta ao usuário** no corpo do 500 e aparece na mensagem da tela (`código a3f9`). É o que troca "consegue reproduzir?" por uma busca de um segundo.
- **Nada de corpo de requisição no log**, e `ocultarSensiveis` apaga senha, token, CPF/CNPJ em qualquer profundidade. Log é lugar clássico de vazamento de dado pessoal.
- Identificador em caminho de URL vira `:id` (e número longo, `:n`) — sem isso cada requisição seria uma "rota" distinta e não haveria o que agrupar. A query string fica de fora, que é onde o usuário digita nome e CPF na busca.
- `/health` não é registrado: o ping de minuto em minuto enterraria o resto.
- Coberto por `npm test` (`tests/log.test.ts`), que **roda sem banco**.

### Agregação de erros (`shared/monitoramento.ts`)

Sentry, **ligado só quando `SENTRY_DSN` existe** — sem a variável nada é iniciado e nada sai, como o assistente sem `ANTHROPIC_API_KEY`.

O log responde *"o que houve nesta requisição"*. Isto responde *"este erro é novo ou já acontece há semanas?"* e *"quantos órgãos ele atinge?"*, e avisa antes do telefonema.

- **Por que serviço externo e não uma tabela nossa:** o erro que mais importa investigar é o que acontece **quando o banco está com problema** — e aí uma tabela não registra nada.
- **Tudo que carrega dado pessoal está desligado explicitamente**, porque os padrões do SDK são permissivos: ele mandaria cookies, cabeçalhos (inclusive o `Authorization`), corpo das requisições, query string e parâmetros de SQL. Cada linha de `dataCollection` é uma decisão, não cópia de exemplo. `beforeSend` (`limparEvento`) é o cinto e suspensório: se uma atualização do SDK mudar um padrão, não vira vazamento silencioso.
- **`dataCollection` é uma lista de exceções, e por isso categoria nova nasce ligada.** Foi assim que três passaram despercebidas até a conferência antes de ativar em produção:
  - **`stackFrameVariables` (default `true`) era o pior.** Manda o *valor* de cada variável local de cada frame do stack: um 500 dentro de um caso de uso levaria o DTO inteiro — CPF, endereço, salário, `senhaHash` —, e nada disso está no corpo da requisição que já era limpo. Está na pilha. Filtrar por nome não serve: o empacotamento renomeia locais (`password` vira `a`), como a própria documentação do SDK avisa.
  - **`genAI` (inputs/outputs)** mandaria a pergunta e a resposta do Assistente da Fase V — e a pergunta é digitada pelo usuário.
  - **`graphQL`**, desligado pelo mesmo princípio, ainda que não haja GraphQL aqui.
  - `limparEvento` passou a **apagar `frame.vars`** também. O `dataCollection` já resolve na origem; o `beforeSend` é o único ponto que continua valendo quando o SDK acrescenta uma categoria e ninguém lembra de atualizar a lista.
- **Queda do processo já é reportada pelo SDK.** `onUncaughtExceptionIntegration` e `onUnhandledRejectionIntegration` são integrações **padrão** do `@sentry/node` — reportá-las à mão no `server.ts` duplicaria o evento. O `registrar()` que existe ali continua, porque vale mesmo sem DSN.
- **`APP_RELEASE`** agrupa o erro por versão publicada. Sem ela o painel junta tudo, e *"isso começou no deploy de ontem?"* fica sem resposta — que é metade do valor da ferramenta.
- **`AppError` não é reportado.** Senha errada e dado inválido são uso normal; no painel virariam ruído até o alerta ser ignorado.
- **O órgão vai como _tag_**, não no corpo: tag é o que o painel agrupa e filtra. É a diferença entre "500 erros" e "500 erros, todos da Prefeitura X" — que costuma ser a resposta inteira.
- `tracesSampleRate: 0`: o que se quer é erro; traço de transação carregaria consulta e parâmetro para fora sem necessidade.
- O `server.ts` também registra `uncaughtException` e `unhandledRejection` — sem isso, "a API reiniciou sozinha às 3h" não deixa rastro nenhum.
- Coberto por `tests/monitoramento.test.ts`, **sem rede e sem banco**: exercita quem decide *se* o erro sai e *o que* vai junto.

## Limites de taxa (`middlewares/limites.ts`)

`/auth/*` é a única família que responde **antes** da autenticação — a única porta que um estranho consegue empurrar. Três limites, por IP:

| Rota | Limite | Conta o quê |
|---|---|---|
| `/auth/login` | 10 / 15 min | **só as falhas** (`skipSuccessfulRequests`) |
| `/auth/esqueci-senha`, `/auth/redefinir-senha` | 5 / hora | tudo, inclusive sucesso |
| API inteira | 300 / min | tudo, menos `/health` |

- **Por IP, nunca por e-mail.** Limitar por conta deixaria qualquer um trancar a conta de qualquer outro só errando a senha dele — trocaria força bruta por negação de serviço dirigida.
- **Sucesso no login não consome cota.** Sem isso, um escritório inteiro atrás do mesmo IP se tranca no meio do expediente. Na recuperação é o contrário, e de propósito: é o pedido *bem-sucedido* que dispara e-mail na caixa de outra pessoa.
- O teto geral não é contra ataque, é contra o laço acidental — um `useEffect` mal escrito disparando mil requisições por minuto derruba o banco de todos os órgãos.
- **`app.set('trust proxy', 1)`** é obrigatório em produção e vem antes dos limites: atrás do proxy da hospedagem, sem isso o `req.ip` de todo mundo é o mesmo e as dez primeiras senhas erradas do sistema trancam todos os órgãos. É **um salto**, não `true` — confiar em todos deixaria forjar o `X-Forwarded-For` e escapar do limite. Ajustável por `TRUST_PROXY`.
- Coberto por `npm test` (`tests/limites.test.ts`), que **roda sem banco**.

## Autenticação e auditoria

**Toda rota exige JWT**, exceto `/health` e `/auth/*`. O middleware `autenticar` valida o Bearer, popula `req.usuario` e abre um **`AsyncLocalStorage`** (`shared/contexto.ts`) com usuário e rota. É esse contexto que permite à camada de dados saber *quem* está operando sem que use cases e repositórios recebam o usuário como parâmetro — a regra de dependência continua intacta.

A trilha é gravada por uma **extension do Prisma Client** (`extensaoAuditoria.ts`), não por chamadas espalhadas pelos use cases: assim vale para qualquer caminho que grave, inclusive código novo.

- **Inclusão não gera log**, em nenhum model. A autoria fica no campo `criadoPor` do próprio registro, preenchido pela extension — é onde ela é consultada na prática. Todas as **40 grades de registros** têm o campo; blocos 1:1 da prestação e ligações do RBAC ficam de fora. A lista de models com o campo é **derivada do schema**, não escrita à mão, então um cadastro novo é reconhecido sozinho. `CRIACAO` segue no enum e nos filtros por causa das linhas gravadas antes dessa mudança.
- `ALTERACAO` guarda **só o diff** (`{ campo: { de, para } }`); `EXCLUSAO` guarda o registro inteiro (última chance de saber o que havia). Soft delete (`definirAtivo`) vira `INATIVACAO`/`REATIVACAO`.
- Operações em lote (a reimportação de CSV apaga e recria tudo) viram **uma** linha com a quantidade, não centenas.
- **Nunca logar** `senhaHash`, `resetTokenHash`, `resetTokenExpiresAt`; `buscaTexto` e `atualizadoEm` também ficam de fora, por serem derivados que mudam a cada gravação e só poluiriam o diff.
- Fora da trilha: tabelas de domínio (`Cbo`, `ClassificacaoEconomica`, `ComponenteDespesa`, `EntidadeAudesp`) e a própria `RegistroAuditoria` — que é **append-only** e se auditar-se-ia em laço infinito.
- **A trilha é recortada por órgão** (`RegistroAuditoria.clienteId`). Sem essa coluna ela seria a única listagem do sistema a atravessar o isolamento: não tem pai de onde herdar o órgão, e um Administrador enxergaria quem alterou o quê nos outros órgãos, com `registroDescricao` (razão social, nome) e o diff inteiro junto. O campo é preenchido **explicitamente** em `registrar()`, porque essa gravação usa o client sem extensions (para não se auditar em laço) e o carimbo automático não roda ali.
- Falha ao gravar a trilha **não derruba** a operação de negócio; vai para o log do servidor.

A trilha guarda também uma **descrição legível** do registro (`registroDescricao`) — razão social, nome ou número, capturada na hora do evento, porque depois de uma exclusão não há mais onde lê-la. Sem ela o log diria "alteraram um Fornecedor" sem dizer qual.

`npm run verificar:auditoria` confere as regras puras (diff, omissão de campos sensíveis e a descrição) sem precisar de banco.

### Restrição por grupo

A auditoria é restrita aos grupos **Administrador** e **Suporte** (`GRUPOS_ADMIN`). São três camadas, e as três importam:

1. `exigirGrupo('Administrador', 'Suporte')` na rota do backend — **a única que protege de fato**;
2. `filtrarPorGrupo` no `NavMenu`, que some com o item;
3. `<RequerGrupo>` no router, para a URL digitada à mão não abrir a tela.

O grupo vem no **token JWT** (`payload.grupo`), preenchido no login a partir de `Usuario.grupoUsuarioId → GrupoUsuario.nome`. Duas consequências operacionais:

- **Tokens antigos não têm o grupo.** Quem já estava logado precisa sair e entrar de novo, senão recebe 403.
- Os grupos são **cadastro livre** (`GrupoUsuario.nome`), não enum, e nenhum seed os cria. Se não existir um grupo "Administrador" ou "Suporte" com usuários vinculados, **ninguém** vê a auditoria. A comparação ignora acento e caixa.

## Histórico de Acessos (logon e logout)

`/acessos` — quem entrou no sistema, quando, de onde e até quando ficou. Irmão da Auditoria: a trilha responde *"quem alterou o quê"*, este responde *"quem esteve aqui"*. As duas são **append-only e só leitura** — não há rota de POST, PUT ou DELETE em `/acessos`, e é essa ausência, não uma regra de tela, que garante o registro.

**O problema que define o desenho:** esta é uma aplicação web com **JWT stateless**, não um programa de mesa. Fechar a aba, matar o processo, perder a conexão e faltar energia **não produzem evento nenhum no servidor** — e o fechamento normal da aba também não. Se a situação dependesse só de logon e logout explícito, "encerrada inesperadamente" não seria a exceção: seria a maioria dos registros, inclusive os de quem trabalhou o dia inteiro. A tela nasceria mentindo.

Daí três sinais, e não dois:

| Sinal | Onde nasce |
|---|---|
| **Logon** | `LoginUseCase` grava a linha e põe o id dela no `jti` do token |
| **Logout** | `POST /auth/logout` — **não existia**; `AuthContext.sair()` só limpava o `localStorage` |
| **Atividade** | `autenticar` carimba `ultimaAtividadeEm`, no máximo uma vez por minuto por sessão |

- **A situação e o tempo não são colunas.** São derivados na leitura por `core/sessao/Sessao.ts`, pela mesma razão do sino ("notificação armazenada nasce desatualizada") e do rateio (percentual recalculado das bases). Um `status = 'ABERTA'` gravado fica errado no instante em que a pessoa fecha o navegador, e consertá-lo exigiria uma varredura noturna — que gravaria uma **hora de logout que ninguém viveu**. Não há job nem cron neste módulo, de propósito.
- **O tempo da sessão abandonada conta até a última atividade, nunca até agora.** É o erro caro: quem fechou a aba às 12h01 com um token de 30 dias apareceria com 29 dias de permanência, e a coluna inteira viraria ficção sem nada quebrar.
- **A ordem das perguntas é a regra**, e o logout vence tudo — inclusive um token já expirado. Depois vem a expiração (nenhuma requisição seria aceita a partir dali), depois o silêncio maior que `JANELA_ABANDONO_MIN` (15 min).
- **O carimbo de atividade tem duas peneiras, e as duas são necessárias.** Um cache em memória evita até a ida ao banco; a condição `ultimaAtividadeEm < limite` no `where` do `UPDATE` é a que vale de verdade, porque o processo reinicia e pode haver vários. Só o cache erraria após um reinício; só o banco custaria uma consulta por requisição. Nada disso é aguardado (`void acessos.tocar(...)`): o histórico não pode atrasar nem derrubar a requisição.
- **`SessaoAcesso` está em `NAO_AUDITAR`, e é a entrada mais importante da lista.** Sem ela, cada usuário conectado geraria 60 linhas de trilha por hora e a auditoria viraria um log de heartbeat.
- **`clienteId` é escrito explicitamente** pelo repositório: o login roda antes de existir contexto de requisição, então o carimbo automático da extension não alcança — exatamente como em `registrar()`, na trilha. Diferente dela, aqui a coluna é **obrigatória**: toda sessão nasce de um login, e não há o caminho "script grava sem órgão".
- **A ordenação cobre só as três colunas reais** (usuário, logon, logout). Tempo e Situação são derivadas e não existem no SQL; ordenar por elas exigiria calcular a situação de todas as linhas antes de paginar. Quem responde à mesma pergunta em Situação é o **filtro**, que recorta no banco — e `verificar:sessoes` confere que a condição SQL classifica igual a `situacaoDaSessao`.
- **`POST /auth/logout` não invalida o token.** Ele continua stateless e válido até expirar; invalidá-lo exigiria uma lista de revogação consultada a cada requisição. O endpoint registra o que diz registrar: a hora em que a pessoa saiu.
- **A troca de órgão do suporte preserva o `jti`.** É a mesma sessão — quem troca de cliente não fez logon de novo. Perdê-lo faria o acesso do suporte aparecer como abandonado justamente quando ele começa a atender alguém.
- **Não há `sendBeacon` no fechamento da aba**, e foi uma tentativa descartada: `pagehide` não distingue fechar de **recarregar**, então um F5 marcaria como encerrada a sessão de quem continua trabalhando. O sinal de atividade já resolve o caso corretamente, com 15 minutos de atraso — errar com atraso é melhor que errar na hora.
- **IP e navegador são guardados**, e são dado pessoal: entram porque sem eles *"entraram na minha conta"* não tem resposta. O relatório do titular da LGPD passou a declará-los, como **resumo** (quantos acessos, o último, e o que é guardado) — nunca a lista com cada IP, que transformaria um pedido de transparência num despejo.
- Recurso `CONFIG_ACESSOS`, restrito aos grupos **Administrador** e **Suporte**, nas mesmas três camadas da Auditoria (gate da rota, `filtrarPorGrupo` no menu, `<RequerGrupo>` no router). **Só a primeira protege de fato.**
- Coberto por **`npm run verificar:sessoes`** (22 checagens, sem banco), por `tests/acessos.test.ts` (a corrente inteira: login → `jti` → atividade → logout, mais o recorte por órgão) e pelo espelho de apresentação em `src/types/acesso.test.ts`.

**Falta:** política de retenção. Uma linha por login cresce para sempre, e "quem acessou o sistema em 2026" não é informação que precise existir em 2031.

## Prazos legais (regra que dirige o Workflow)

A Fase V tem **4 prazos distintos** que o Workflow deve controlar:
1. **Cadastro do Ajuste** — 10 dias úteis após a assinatura (interação direta/tela).
2. **Cadastro do Termo Aditivo** — 10 dias úteis após a assinatura (interação direta/tela).
3. **Declaração Negativa** — por **periodicidade do órgão** (fonte: `Fase_V_entidades`): **Quadrimestral** (Prefeituras/Autarquias/Fundações Típicas; UGEs estaduais) = 5 dias úteis após o quadrimestre; **Anual** (demais, ex. Câmaras) = 15 dias úteis após o ano.
4. **Prestação de Contas** — **anual e consolidada** (Manual v1.18 = "prestação anual"; descritor `mes = 12`), até **30/06 do exercício subsequente** ao repasse (repasse 2025 → até 30/06/2026). Piloto = 2025; obrigatório a partir de 01/jan/2026.

Ou seja, a periodicidade Quadrimestral/Anual do `Fase_V_entidades` dirige o prazo da **Declaração Negativa**; a **Prestação de Contas** é sempre anual (30/06). Detalhes em `Documentação/REGRAS_NEGOCIO_FASE_V.md` (§5).

**Há duas Declarações Negativas, e não se confundem** (tela `/declaracao-negativa`, uma aba para cada):
- **De Ajustes** (Manual "Declaração Negativa"): por **tipo de ajuste e período** — "não assinei Convênio neste quadrimestre". É a do prazo do item 3. **Sem API**: feita na tela do Audesp (Ajustes → Declaração). O sistema calcula, por período, que tipos faltam (tipo com ajuste assinado no período não se declara) e guarda em `NegativaAjuste` o que o usuário marcou como enviado; o sino só cobra os tipos pendentes e some quando o período está em dia. Regra em `core/declaracaoNegativa/negativaAjustes.ts`.
- **Da Prestação de Contas** (manual v1.19, §2.8 e §36): por **ajuste e exercício**, para o ajuste **sem repasse nos exercícios iniciais** (a obrigação começa no ano da assinatura). Tem **JSON** (só descritor + `codigo_ajuste`, schema `declaracao_negativa_schema_v1_14.json`) e **API** (`/f5/declaracao-negativa`). No sistema é uma `PrestacaoContas` com `declaracaoNegativa = true`: reaproveita criação, protocolo, status e transmissão, mas o montador e a conferência desviam cedo para `application/montador/montarNegativa.ts`, e a tela não mostra blocos. Uma prestação enviada depois para o mesmo exercício a sobrescreve no Audesp.

**Prestação transmitida à produção fica travada** (`core/prestacao/trava.ts`). Cada envio aceito grava o JSON exato e o sha-256 em `PrestacaoEnvio`; com envio à PRODUCAO e status ENVIADO/ARMAZENADO, toda escrita em `/prestacoes/:id/...` responde 409 `PRESTACAO_TRAVADA` (a trava é **uma só**, no router, não em cada bloco). Piloto não trava; REJEITADO destrava. Reabrir é `POST /prestacoes/:id/retificacao`: prestação vira retificação; negativa vira prestação (com flag de retificação só se houver exercício posterior armazenado). Retificar avisa e exige ciência quando o TCESP vai excluir exercícios posteriores. Reenvio à produção de prestação já ENVIADA/ARMAZENADA é recusado antes de chamar a API.

**Arquivos não moram mais no banco** (`infrastructure/armazenamento/arquivos.ts`). Todo arquivo — anexos, notas, estatuto, atas, certidões, termo de ciência, ajuste assinado, foto — passa por `guardar`/`abrir`/`descartar`. Com `R2_*` no `.env`, vai ao Cloudflare R2 e o registro guarda só a chave (`…Chave`), com a coluna `Bytes` nula; sem `R2_*`, continua no banco como antes. A leitura aceita os dois (e cai para a cópia do banco se o R2 falhar), o que permite migrar sem parar: `npm run migrar:arquivos` copia e confere o sha-256 sem apagar nada; `-- --limpar` anula os bytes só do que já está conferido no R2. Repositório novo que gravar arquivo tem de usar esta tomada — gravar `Bytes` direto recriaria o problema que levou o backup a 127 MB.

**A sessão é conferida a cada requisição** (`VerificarSessaoUseCase`, cache de 30 s): usuário inativado, grupo trocado, marca de Suporte retirada ou logout derrubam o token já emitido. Antes disso o token valia até expirar (até 30 dias). Renomear um grupo derruba as sessões dos membros — eles entram de novo.

**Alertas de operação, só para o Suporte**: backup (lê o `backup.log` apontado por `BACKUP_LOG` no `.env`) e falha de envio de e-mail (memória do processo). Nasceram dos 17 dias de novembro/2026 em que o backup não saiu do servidor e a recuperação de senha não chegou, sem ninguém saber.

## Comandos (após a inicialização do backend)

No `backend/`:
- `npm run dev` / `npm start` — sobe a API (`/api`, healthcheck em `/api/health`).
- `npm run typecheck` — `tsc --noEmit`.
- `npm test` — testes de integração (precisa de `DATABASE_URL_TEST`; sem ela, pula).
- `npx prisma format` / `npx prisma generate` — formatar o schema / gerar o client tipado.
- **Mudança no banco tem histórico** (`prisma/migrations`, desde 01/12/2026). `npm run db:nova-migracao -- nome` grava o SQL da mudança comparando `schema.prisma` com `schema-aplicado.prisma` (sem banco) — **leia o SQL**: renomear campo sai como DROP + ADD e apaga o dado; troque por `RENAME COLUMN`. Em produção, `npm run db:migrar` (`prisma migrate deploy`). O `db:push` foi desligado de propósito. A CI recusa schema alterado sem migração e aplica o histórico inteiro num banco vazio.
- `npm run dominios:gerar` / `npm run dominios:seed` — regerar e carregar CBO, classificação econômica e entidades do Audesp (tabelas grandes, no banco).
- `npm run verificar:entidades` — confere a tabela de entidades do Audesp (sem banco).
- `npm run dominios:fase-v` — regerar as tabelas de domínio do JSON Schema (front + back).
- `npm run verificar:montador` — conferir o montador contra o schema e as regras de negócio (sem banco).
- `npm run verificar:auditoria` — conferir as regras da trilha de auditoria (sem banco).
- `npm run verificar:workflow` — conferir as regras das tarefas de acompanhamento (sem banco).
- `npm run verificar:agenda` — conferir visibilidade, recorrência e validação da agenda (sem banco).
- `npm run verificar:rateio` — conferir a aritmética dos percentuais e as regras do Cadastro do Rateio (sem banco).
- `npm run verificar:ofx` — conferir o leitor de extrato OFX e as regras de sugestão da conciliação (sem banco).
- `npm run verificar:conferencia` — conferir o critério do painel "esta prestação está pronta?" (sem banco).
- `npm run verificar:metas` — conferir a geração dos períodos do Plano de Metas e a validação da meta (sem banco).
- `npm run verificar:plano` — conferir as competências do Plano de Aplicação segundo a vigência (sem banco).
- `npm run verificar:sessoes` — conferir a leitura do histórico de acessos (situação, permanência e o corte do filtro; sem banco).
- `npm run verificar:tenant` — conferir o isolamento multi-tenant (sem banco).
- `npm run tenant:backfill` — atribuir um órgão aos registros anteriores ao multi-tenant (roda **uma vez**).
- `npm run financeiro:backfill` — ligar os lançamentos financeiros antigos ao novo modelo (roda **uma vez**, e simula por padrão; use `-- --executar`). **Depois do `tenant:backfill`**, e **antes** de usar as abas de seleção da prestação.
- `npm run suporte:conceder -- <email>` / `suporte:revogar` / `suporte:listar` — marca da equipe do fornecedor.
- `npm run bootstrap -- --orgao … --cnpj … --email … --senha …` — **banco vazio**: cria o primeiro órgão, o grupo e o primeiro usuário (com marca de suporte). Recusa rodar se já houver usuário.

No `frontend/`: `npm run dev` (Vite em :5173) e `npm run build`.

**A CI roda tudo isso a cada push e pull request** (`.github/workflows/ci.yml`): typecheck dos dois projetos, os catorze `verificar:*`, o `npm test` e o build do frontend. O job do backend sobe um **Postgres de serviço** e aponta `DATABASE_URL_TEST` para ele — é lá que os testes de integração efetivamente rodam, já que a máquina de desenvolvimento pode não ter banco.

### Divisão do bundle

Cada tela é um pedaço próprio (`lazy` + `Suspense` em `App.tsx`), baixado quando se entra nela. Antes tudo vinha num arquivo só de ~1 MB, e a tela de login esperava pelo Espelho, pelos Relatórios e pela Agenda antes de aparecer.

- **Login, Dashboard e o layout ficam no pedaço inicial**, de propósito: adiar o Login seria trocar a primeira tela por um spinner, e o Dashboard é sempre o que vem logo depois.
- **`vendor` separado** (React + roteador, em `vite.config.ts`). O ganho não é a primeira carga — é a segunda: essas bibliotecas mudam quando se atualiza uma dependência, o código muda toda semana, e juntos cada publicação invalidava o cache dos dois. **Os ícones ficam de fora**: `lucide-react` é árvore-sacudível e cada tela puxa os seus, então prendê-lo ali traria o conjunto inteiro para o primeiro acesso.
- O `import()` precisa ficar **literal** no código — o ajudante `pagina()` existe só para fazer a ponte com as exportações nomeadas. Passar o caminho por variável desativaria a divisão inteira, em silêncio.
- **`LimiteDeCarga` é a contrapartida.** Dividir criou um risco que não existia: uma aba aberta durante uma publicação depende de um arquivo que pode ter sido substituído, e o 404 derruba a árvore em tela branca. Ele recarrega **uma vez**, com a marca no `sessionStorage` e não no estado — a recarga apaga o estado, e sem a marca um erro persistente viraria laço de recargas, bem pior que a tela branca. Erro que não seja de carga ele **não** engole: vai para o console, senão o defeito se esconderia atrás de um "recarregue".
- **A publicação não apaga os pedaços antigos** (o `scp` só sobrescreve). É o que mantém a aba antiga funcionando, e por isso o `dist/` do servidor acumula arquivos — limpar exige conferir que ninguém está com a versão anterior aberta.

Duas camadas de checagem automatizada:

- **`verificar:*`** (montador, auditoria, alertas, permissões, assistente, workflow, tenant, agenda, rateio, ofx, conferência, metas, plano, sessões) — regras puras, **sem banco**. Rodam em qualquer lugar e são a rede do dia a dia.
- **`npm test`** (vitest + supertest) — integração de verdade, **com Postgres**. Cobre duas coisas, e as duas são ligações que nenhum teste puro alcança:

  - **O isolamento multi-tenant** (`tests/isolamento.test.ts`), de ponta a ponta: dois órgãos provisionados, e cada cenário provando que um **não** alcança o outro (listagem, busca por id, alteração, busca global, contagem, usuários, `/orgaos`).
  - **O caminho da prestação** (`tests/prestacao.test.ts`), do cadastro ao `documentoJSON`. `verificar:montador` já valida o montador contra o JSON Schema oficial, mas parte de um `DadosMontagem` **sintético**: ninguém provava que o que sai do banco chega naquele formato. Entre a nota digitada e o documento há um repositório com trinta `select`, um `toDomain` por bloco e o montador — um campo que pare de ser carregado atravessa os catorze `verificar:*` sem acusar nada, e o documento sai válido, é aceito, e volta como inconformidade meses depois. O teste digita de um lado e confere **campo a campo** do outro. As asserções nunca são sobre a existência do bloco: `documentos_fiscais` com um item vazio passaria num teste que só conta o tamanho da lista.

  Sem `DATABASE_URL_TEST` a suíte **pula** em vez de falhar — quem clonou para mexer no frontend não deve ver vermelho por não ter Postgres. Para rodar de fato:

  ```
  DATABASE_URL_TEST="postgresql://…/solucaots_test" npm test
  ```

  O banco apontado é **truncado** a cada rodada; a variável é separada de `DATABASE_URL` exatamente para isso.

  É a única camada que prova as ligações inteiras — no isolamento, claim `cli` → `AsyncLocalStorage` → as duas extensions na ordem certa → o SQL com o recorte; na prestação, formulário → repositório → montador → JSON. Qualquer elo pode se soltar num refactor sem nada quebrar visivelmente: no primeiro caso o sistema continua funcionando, e vazando; no segundo, transmitindo um documento incompleto que o schema aceita.

No `frontend/`, **`npm test`** (vitest) cobre a lógica pura que erra em silêncio: dígitos verificadores de CPF/CNPJ, a ida-e-volta da máscara de moeda (é ela que transforma o que o usuário digitou no valor da prestação), `dataBr` sem deslocamento de fuso e as regras da agenda espelhadas do backend (`deslocar`, `podeArrastar`, `podeExcluir`).

**A regra de prazo das tarefas está escrita duas vezes** — `core/tarefa/Tarefa.ts` no backend e `types/tarefa.ts` no front. Podem divergir sem nada quebrar: a grade diria "em dia" e o servidor consideraria atrasada. `src/types/tarefa.test.ts` fixa os mesmos limiares dos dois lados (inclusive o `≤ 7 dias` inclusivo) e é onde a divergência aparece.

**Os períodos da meta também** — `core/meta/periodos.ts` e `types/meta.ts`. O formulário precisa desenhar o quadro *enquanto* se escolhe a periodicidade e a vigência, muito antes de enviar. Divergindo, a tela oferece períodos que o servidor recusa, numa mensagem sobre um período que o usuário não digitou — ele o recebeu pronto. `src/types/meta.test.ts` trava os mesmos casos de `verificar:metas`, com os mesmos números.

## Assistente da Fase V

Ícone ao lado da lupa na barra superior. Responde sobre a Fase V e sobre o uso do sistema **ancorado na documentação embarcada** — não no conhecimento geral do modelo. Backend: `POST /assistente` (streaming SSE) e `GET /assistente/status`.

A base é gerada por `npm run assistente:base` e **versionada** em `backend/src/infrastructure/assistente/base/` (~274 KB), como as tabelas de domínio: produção não precisa do `pdftotext` nem dos PDFs. Fontes: 5 manuais do TCESP, a síntese `REGRAS_NEGOCIO_FASE_V.md`, a síntese da **Formação Qualificação 2026** e o **mapa de navegação extraído do `navigation.ts` do frontend** — é ele que impede o assistente de inventar caminho de tela.

- **A formação entra como orientação e jurisprudência, não como norma**, e o título do documento diz isso — é com ele que o assistente cita a fonte. Confundir uma decisão de plenário com o texto do manual faria o usuário defender em processo algo que a lei não diz. Ela responde o que o manual não responde: *"posso ratear a despesa da matriz?"*, *"que nível de detalhe o Tribunal quer no custo?"*, *"'em até 90%' serve como meta?"*.
- **A síntese e a formação vêm antes dos manuais na ordem do corpus.** As duas são curtas e dizem o que a regra significa na prática; o manual diz o que o campo aceita.
- Os dois arquivos entram por **cópia**, não por `pdftotext`: não há PDF de origem. Editar `Documentação/FORMACAO_TCESP_2026_TERCEIRO_SETOR.md` exige rodar o gerador (ou copiar à mão) — senão a base fica com a versão antiga, e nada acusa.

- O corpus inteiro vai no prompt a cada pergunta, sem busca por trechos: a regra que responde costuma estar numa tabela que não repete as palavras da pergunta, e o que o modelo não recebe ele não cita — supõe. Com o manual todo à vista, "não encontrei na documentação" passa a ser verdade verificável.
- O corpus entra com `cache_control` (TTL 1h) antes de qualquer conteúdo volátil — a partir da 2ª pergunta custa ~1/20 no Opus 5.5. Não coloque data, usuário ou id de requisição antes dele: invalida o cache inteiro.
- Modelo `claude-opus-5-5` com `effort: low` explícito — a tarefa é localizar e reproduzir, não raciocinar longamente. No 5.5 o pensamento não se desliga (o esforço é o controle, e o padrão é `medium`), o teto de tokens inclui o pensamento (16 mil) e recusa por engano dos classificadores cai no modelo reserva (`fallbacks: 'default'`, beta `server-side-fallback-2026-07-01`).
- **`npm run verificar:assistente`** confere que a base está completa e que o mapa de navegação bate com o menu real (nos dois sentidos). Rode depois de mexer em `navigation.ts` — menu alterado sem regerar a base faz o assistente ensinar tela que não existe. `npm run assistente:base -- --so-navegacao` regera só o mapa de telas, sem precisar do `pdftotext` nem dos PDFs.
- Sem `ANTHROPIC_API_KEY` o `status` responde `disponivel: false` e o ícone some da barra.

## Alertas do sino (prazos e pendências)

`GET /alertas` devolve prazos legais e pendências **calculados a cada consulta**, não gravados. Notificação armazenada nasce desatualizada — a certidão é renovada e o aviso continua lá —, e um prazo errado no sino é pior que sino vazio. Não há tabela nem processo de geração para manter.

Cinco fontes, todas em dados que já existem: prestação `REJEITADO`; `DocumentoRegularidade.dataVencimento` e `Certidao.vigenciaFinal`; `Ajuste`/`TermoAditivo.dataAssinatura` + 10 dias úteis; `Cliente.periodicidade` (Declaração Negativa, 5 ou 15 dias úteis); e 30/06 para a prestação anual.

- **Dias úteis sem feriados** (`shared/diasUteis.ts`): feriado empurra o vencimento para a frente, então o prazo calculado é sempre ≤ o real — avisa cedo, nunca tarde. É onde o calendário oficial encaixa quando existir. A tela diz isso ao usuário.
- Janela: aparece a partir de 30 dias do vencimento e some 60 dias depois de vencido — passado isso é pendência antiga, não alerta.
- O prazo de cadastro de Ajuste/Aditivo é **lembrete**, não status: esse cadastro é feito na tela do TCESP, fora daqui, então o sistema não sabe se já foi enviado. O texto do alerta não pode sugerir que sabe.
- **`npm run verificar:alertas`** roda as regras contra datas fixas, sem banco. Foi ele que mostrou que minha contagem de 10 dias úteis estava errada na cabeça, não no código.

## Dashboard

A tela de entrada mostra, além das contagens dos cadastros:

- **Faixa de execução das parcerias** no topo — valor global, repassado, pago e **em poder da OSC**. Fica acima das contagens de propósito: "quantos fornecedores tenho" é a informação menos acionável da tela e ocupava o lugar mais nobre. Reusa `GET /relatorios/execucao`; somar por conta própria faria o Dashboard mostrar um número e o relatório outro.
- **Cartão da Agenda**, logo abaixo da execução — os próximos 7 dias e o que ficou sem registro. Compromisso é a única coisa do sistema com **hora marcada**: prazo se cumpre até o fim do dia, reunião começa às 14h30. É o segundo painel da tela, antes das contagens, pelo mesmo motivo da faixa de execução: "quantos fornecedores tenho" não muda o que se faz hoje. Reusa `GET /compromissos` com a mesma janela e a **mesma visibilidade** da tela da Agenda — consulta própria seria a chance de o Dashboard mostrar o particular que a Agenda esconde.
- **Cartão de Fiscalização** no rodapé — os quatro números do resumo e as **5 tarefas mais atrasadas**. Mostra atrasadas, não abertas: aberta é trabalho normal, atrasada é exceção que já passou despercebida.

Cada painel **só aparece com permissão** no recurso correspondente (`RELATORIOS`, `FISCALIZACAO`) e **some sozinho** se a consulta falhar ou se não houver dado — um cartão vazio na tela de entrada ensina a ignorá-la.

### A hierarquia da tela, e as doze requisições que ela custava

As **seis contagens de cadastro** ocupavam o topo do Dashboard — e custavam **doze requisições**: duas por cadastro (o total e só os ativos), cada uma uma listagem paginada em `pageSize: 1` da qual se aproveitava apenas o campo `total`. Era **mais da metade** de tudo que a tela de entrada pedia ao abrir, gasto no bloco que este próprio arquivo já chamava, duas vezes, de "a informação menos acionável da tela".

Hoje elas fecham a tela (`FaixaCadastros`, no rodapé) e custam **uma**: `GET /dashboard/contagens`. O carregamento caiu de **22 para 11** requisições.

- **O endpoint atravessa seis recursos, então o gate não fica na rota.** Um `exigirPermissao` único só saberia responder "tudo ou nada"; quem recorta é o **caso de uso**, cadastro por cadastro, pela permissão do próprio recurso. A justificativa está em `LIBERADAS` — e é por isso que ela é mais longa que as outras.
- **Isso apertou uma folga que ninguém via.** A grade antiga não consultava permissão nenhuma: quem não tinha acesso a Colaboradores ficava sabendo quantos existem. Não é vazamento grave — é contagem, sem conteúdo —, mas é informação sobre uma tela que a pessoa não deveria nem procurar, e a regra da casa é que quem não tem acesso não vê o item. O filtro é **do servidor**: escondê-lo na tela deixaria a rota respondendo a quem a chamasse direto.
- **`IPermissoesLeitor` existe por causa da regra de dependência.** O caso de uso precisa saber o que o grupo pode ler, e quem sabe isso é o cache em `infrastructure`. Importá-lo de `application` inverteria a regra; a porta custa cinco linhas.
- **`null` ≠ lista vazia.** "Grupo nunca configurado" (que neste RBAC libera tudo) volta como `null`; tratá-lo como conjunto vazio devolveria zero cadastros justamente para quem tem acesso a todos.
- **Bens Cedidos não tem coluna `ativo`.** A tela antiga pedia `filtros: { ativo: true }` para ele assim mesmo e recebia o total de volta, exibindo "todos ativos" sobre um cadastro que não conhece a distinção. Hoje `ativos` vem **nulo** e a faixa mostra só o total.
- **O custo que importava nunca foi o do banco.** `count` com índice é barato; eram as doze idas e voltas HTTP. No servidor elas continuam até doze, em paralelo e na mesma conexão.

### Gráficos do Dashboard

Os quatro primeiros gráficos do sistema. Ficam **abaixo dos KPIs** de propósito: contagem de cadastro se confere de vez em quando; isto é o que se olha.

**Nenhuma biblioteca, e nenhum endpoint novo.** Recharts custaria ~100 KB gzipados no pedaço inicial para desenhar retângulos — e o `vendor` separado existe justamente para esse cuidado. Os quatro saem em HTML + CSS (`components/graficos/`) e custaram **+3,8 KB gzip**. Os dados já vinham de `/relatorios/*`; o da execução não custa requisição nenhuma, porque o painel **já buscava as linhas e as descartava** depois de somadas.

| Gráfico | Forma | Por que essa forma |
|---|---|---|
| Execução por parceria | barra empilhada horizontal, rampa **ordinal** | a ordem *a repassar → em poder da OSC → pago* é o significado; lê-la como três categorias jogaria fora a progressão |
| Concentração de fornecedores | **ênfase** (um matiz + cinza) | **não é um Pareto clássico**: aquele desenha barras de valor com linha de acumulado por cima, em **dois eixos y** — a forma mais comum de enganar o próprio leitor. Aqui há um eixo só, e o acumulado vira a frase ("3 de 47 credores concentram 80%") mais a cor de quem o compõe |
| Repasses previsto × realizado | **dumbbell** | o que se mede é a **distância** entre dois instantes; duas barras lado a lado respondem "qual é maior", que é a pergunta errada. O atraso é literalmente o comprimento do traço |
| Prestações por situação | barra empilhada, paleta de **estado** | estado é escala reservada: estes tons nunca viram "série 4", e por isso cada um significa sempre a mesma coisa |

- **As cores não foram escolhidas a olho.** Cada conjunto passou num validador (banda de luminosidade, piso de croma, separação sob protanopia/deuteranopia e contraste contra a superfície), **nos dois modos**. O escuro tem passos **próprios**: inverter o claro automaticamente reprova — `#dcedfa` sobre papel branco dá 1,17:1 e some. As três primeiras tentativas falharam, e é por isso que a regra é computar em vez de julgar.
- **Vivem como variáveis CSS** (`--g-*`, em `index.css`), não como classe do Tailwind. Duas razões que se somam: o SVG/`style` precisa do **valor**, e classe montada em tempo de execução passa no typecheck sem pintar nada — o mesmo defeito que as cores da Agenda já tiveram. Com variável, o tema escuro troca a cor sem o componente saber que existe tema.
- **A escala é compartilhada entre as linhas**, não 100% por linha. Com cada linha normalizada, uma parceria de R$ 20 mil parada ocuparia a mesma largura de uma de R$ 2 milhões parada — e a tela esconderia justamente a diferença que importa.
- **A ordenação da execução é por saldo em poder da OSC**, não por valor global. Por valor global seria um ranking de tamanho, que a tela de Relatórios já dá e que não muda o que se faz hoje; por saldo, responde à pergunta que a faixa de totais logo acima deixa no ar: *de quem* é o dinheiro parado.
- **O vão de 2px entre segmentos é da superfície**, não um contorno: traço em volta da marca é tinta que não é dado. O mesmo vale para o anel dos pontos do dumbbell, que é o que os mantém legíveis quando o atraso é curto.
- **Texto nunca veste a cor da série.** Rótulo, valor e legenda usam os tons de `ink`; a identidade vem da bolinha ao lado. Azul claro é ilegível como texto sobre fundo branco.
- **Estado nunca anda sozinho na cor**: vem com ícone e rótulo. Na superfície clara o âmbar fica abaixo de 3:1 por desenho, e o par é a compensação — não enfeite.
  - **E a legenda de estado aparece mesmo com uma situação só** (`<Legenda estado>`). A regra geral — série única dispensa legenda, porque o título já diz o que está plotado — **não vale para estado**: o título diz *o que* foi desenhado, não *qual* estado a cor representa, e estado carrega um juízo (aceito, rejeitado, em elaboração) que ninguém deduz olhando. Num órgão com uma única prestação em elaboração, a barra saía sem nada que a explicasse.
- **A seção de análise usa `auto-fit`, não três colunas fixas.** Cada painel some sozinho quando não tem dado que compare — e uma grade de número fixo continuava reservando as faixas vazias: com dois ajustes e uma prestação, sobravam dois terços de tela em branco ao lado do único painel que restou. Faixa sem item colapsa; quem decide quantas colunas há é o conteúdo, não um número escrito no layout. Grade fixa e painel auto-ocultável são incompatíveis.
- **Todo painel some sozinho** se a consulta falhar ou se não houver dado que compare (menos de duas parcerias, menos de duas parcelas). Cartão vazio na tela de entrada ensina a ignorá-la, que é o pior defeito que um painel pode ter. O que não cabe no gráfico vai por escrito: ajuste **sem nenhuma prestação** não aparece em exercício nenhum, e é exatamente a lacuna que a tela existe para revelar.
- A aritmética fica em `graficos/escala.ts` e é travada por `escala.test.ts`: `emDias` não desloca o fuso (`new Date('2026-03-01')` volta como 28/02 em São Paulo) e `normalizar` devolve 0 — nunca `NaN` — quando a janela tem largura zero, o que acontece de verdade com todas as parcelas no mesmo dia. `NaN` viraria `left: NaN%`, que o navegador descarta **em silêncio**.

## Agenda de Compromissos

`/agenda` — reuniões de monitoramento, visitas in loco, Comissão de Monitoramento e Avaliação (Lei 13.019, arts. 58-59), audiências e compromissos no TCESP. Calendário mensal + lista.

**Compromisso *acontece*; tarefa *vence*.** É a distinção que justifica a tabela separada em vez de mais um recorte da Fiscalização: uma reunião não fica "atrasada há 3 dias" — ela ocorreu, foi cancelada, ou ainda vem. O que sobra dela é o **registro** do que foi tratado.

### Visibilidade — a regra de segurança do módulo

Três níveis, em ordem de precedência (`core/compromisso/visibilidade.ts`):

| Nível | Quem vê |
|---|---|
| `PARTICULAR` | **só o criador** |
| `RESTRITO` | criador + participantes + membros dos grupos convidados |
| `ORGAO` | todos do órgão (o recorte por tenant continua valendo por cima) |

- **Nem administrador vê um particular.** Perfil administrativo autoriza operar o sistema, não ler a agenda pessoal de um colega. Quem quiser essa exceção precisa criá-la de forma explícita e auditável, não herdá-la de um cargo.
- **A regra é aplicada na consulta**, em `PrismaCompromissoRepository.filtroDeVisibilidade` — não na tela. Manipular filtro, URL ou id não revela nada, porque o SQL já sai recortado. O `podeVer` puro do core existe para provar a mesma regra sem banco; se os dois divergirem, `verificar:agenda` acusa.
- **"Não é seu" e "não existe" devolvem a mesma resposta.** Um 403 distinguível de um 404 confirmaria que aquele id existe.
- **O vínculo de grupo é com o grupo, não com a lista de membros do momento** — quem entrar depois passa a ver, sem nada ser reprocessado.
- **Ver ≠ alterar ≠ excluir.** Ser convidado dá direito de ver; alterar é do criador, do responsável, ou de quem tem faixa **Total** em `AGENDA`. **Excluir é mais estrito** (`podeExcluir`): alterar é operar o compromisso, excluir é apagá-lo, e o registro é de quem o criou. O **criador apaga o que é seu com qualquer faixa** — exigir Total para desmarcar a própria reunião transformaria um cadastro pessoal em pedido ao administrador. O **responsável designado não exclui**: o caminho dele é **Cancelado**, que tira da agenda sem descartar o histórico. Nenhum dos dois alcança um particular alheio. Reusa o RBAC existente em vez de criar uma escala paralela de ações.
- **O gate da rota cede à propriedade.** `DELETE /compromissos` entra pela faixa de **Edição** (`exigirPermissao('AGENDA', { DELETE: 'UPDATE' })`), porque "é seu?" é pergunta que a matriz não enxerga da rota — quem responde é o caso de uso, olhando o `criadoPor`. Alcançar o compromisso dos outros continua exigindo Total. É a única rota do sistema com ação por método; o `exigirPermissao` ganhou essa forma para isso.

### Recorrência e desempenho

- Guardada como **regra**, não materializada em linhas: um "toda semana, sem fim" seriam infinitas cópias, e editar a série passaria a ser varrer centenas delas. A expansão acontece na leitura (`expandirRecorrencia`), limitada por `MAX_OCORRENCIAS`.
- **A janela de datas é obrigatória** na API e limitada a 92 dias. Sem isso, abrir a agenda carregaria anos — e a expansão tornaria o custo pior. O índice `[clienteId, inicioEm]` serve exatamente a essa consulta.
- Ocorrência expandida vem marcada com `ocorrencia: true`; a tela avisa que editar ali altera a série inteira.

### Regras menores que carregam peso

- **O registro só existe depois de REALIZADO.** Guardar a ata de um encontro que o sistema considera não realizado deixaria o histórico afirmando o que foi tratado num evento que não houve. Voltar para agendado **apaga** o registro.
- **`RESTRITO` exige alguém.** Restrito sem participante nem grupo é um particular com o rótulo errado — e o rótulo é lido pela regra de segurança.
- **"Sem registro" não é atraso**: compromisso passado que continua `AGENDADO` significa que ninguém fechou o que houve.
- **Do compromisso nascem providências** (`Tarefa.compromissoId`). Compromisso que gerou tarefas **não pode ser excluído** — o caminho é **Cancelado**. São duas perguntas distintas na exclusão, nesta ordem: *de quem é* (`podeExcluir`) e *sobrou rastro* (as tarefas).
- **Excluir é alcançável das quatro vistas.** Na lista, pelo botão da grade; nas de dia, semana e mês, pelo botão no rodapé do formulário — sem ele, quem trabalha no calendário trocaria de vista só para desmarcar algo que criou. Fica à esquerda, longe de "Salvar": excluir não é o caminho comum, e vizinho do confirmar vira clique errado.
- Cor é **token da paleta**, não hex: a tela decide como pintar e o tema escuro continua legível. A mesma cor aparece de duas formas — **cheia** na bolinha e nos blocos da grade horária, e em **marca d'água** no fundo da linha (mês e lista). A bolinha identifica; a lavagem faz o olho *agrupar* sem comparar pontos de 6px. Fica a 10% no claro e 20% no escuro, porque sobre fundo escuro a mesma opacidade quase some; **cancelado fica de fora**, senão a linha riscada teria o mesmo peso visual das que ainda valem. As quatro variantes de cada cor estão escritas **por extenso** em `CORES` — o Tailwind só gera o que consegue ler no código, e classe concatenada em tempo de execução passa no typecheck e não pinta nada. `npm test` trava essa forma literal.
- Lembrete guarda a **antecedência**, não o instante: se a reunião mudar de hora, ele acompanha. **Não há canal de e-mail** — modelar um que nada dispara seria pior que não ter: a estrutura sugere que funciona e o usuário confia num aviso que nunca vem.
- Os vínculos são substituídos por inteiro na edição — calcular o diff de participantes daria uma trilha mais fina, mas trocaria uma operação previsível por três.

### O lembrete no sino

O aviso aparece no **sino**, no padrão dos demais alertas: **calculado na consulta, nunca gravado**. Notificação armazenada nasce desatualizada — a reunião muda de hora e o aviso continua marcando a antiga.

- `GET /alertas` passou a **ter dono**: o sino carrega a agenda, e agenda tem visibilidade. Sem o espectador, o lembrete de um compromisso particular apareceria para todo mundo — o sino viraria a porta dos fundos.
- Medido em **minutos**, não em dias: a reunião é daqui a pouco. Por isso `dias` vai nulo e o texto diz "em 30 min" / "agora".
- Recorrência expandida também aqui, mas **só a próxima ocorrência**: avisar de todas as repetições futuras encheria o sino com a mesma reunião dezenas de vezes.
- O id é `compromisso:<id>:<minutosAntes>` — duas antecedências são dois avisos distintos.

### Vistas

**Dia**, **semana**, **mês** e **lista**. Dia e semana são a mesma `GradeHoraria` com 1 ou 7 colunas: separá-las duplicaria o posicionamento por horário, que é a única parte difícil — e onde um erro aparece como reunião no lugar errado do dia. Compromisso de **dia inteiro** fica numa faixa acima da grade, não ocupando 24 horas de altura.

**Cada vista pede exatamente a janela que mostra** — a de dia não carrega o mês.

### Arrastar para remarcar

Endpoint próprio, `PATCH /compromissos/:id/horario`, que muda **só** o horário. Não é um PUT: a grade não tem por que devolver título, pauta e lista de convidados para mover uma reunião meia hora, e reenviar parcialmente apagaria em silêncio o que ficasse de fora.

- **Três coisas não se movem** (`podeArrastar`, no core e espelhado em `types/compromisso.ts`): **série recorrente** — a grade mostra repetições expandidas, que não existem como linha, e arrastar uma delas moveria a série inteira; **realizado** — já aconteceu, e o registro descreve aquele horário; **cancelado** — não vai ocorrer. A regra existe nos dois lados porque a tela precisa da resposta *antes* do gesto: um bloco que se deixa arrastar e depois recusa a gravação é pior que um bloco que não se move.
- **Recusar, não avisar.** Arrasto é gesto que se dispara sem querer; perder a hora de uma reunião por um clique torto é caro.
- **A grade usa eventos de ponteiro; o mês, o *drag and drop* do HTML.** Não é inconsistência: no mês o alvo é uma célula, e o nativo resolve teclado e toque de graça; na grade o alvo é um **instante** — é preciso converter pixel em minuto, prender ao passo de 15 e desenhar a prévia enquanto o dedo ainda está na tela.
- **A prévia é o ponto.** O bloco acompanha o ponteiro e mostra onde vai cair antes de soltar; remarcar às cegas seria pior que abrir o formulário. `Esc` desiste.
- **No mês só muda o dia, e a hora é preservada** — aquela vista não mostra horário suficiente para remarcá-lo, e mexer na hora sem que ninguém peça seria pior que não mover.
- Gravação **otimista**: o bloco já está sob o dedo do usuário no lugar novo, e devolvê-lo ao antigo até a API responder pareceria falha. Recusa restaura a lista e mostra o motivo.
- A aritmética (`deslocar`) fica em `types/compromisso.ts` e é coberta por `npm test` no frontend: mover preserva a duração, redimensionar mexe só no fim e não encolhe abaixo de 15 min. É erro que não quebra tela nenhuma — só grava a reunião numa hora que ninguém escolheu.

### O que ainda falta

- Notificar o convidado na criação/alteração (§8).
- Recurso `AGENDA`. Coberto por `npm run verificar:agenda` (38 checagens) e pelos lembretes em `verificar:alertas`.

## Plano de Metas

Aba **Programas e Metas** no dossiê do Ajuste. O cadastro do plano é feito na **tela do TCESP** — não transmitimos nada daqui; o que a Fase V transmite é só o **realizado**, no Relatório de Atividades da prestação (§19). Esta tela guarda o **previsto**, que é o que faltava para a aferição ter contra o que ser comparada.

**Por que isso merece cuidado:** a aferição é confrontada pelo Tribunal com o plano cadastrado lá, em **código, nome, período e periodicidade**. Divergir num período não quebra nada aqui — quebra lá, meses depois.

- **Três tipos, e o tipo decide quais campos existem** (`core/meta/Meta.ts`). A **qualitativa não quantificável** não tem unidade de medida nem quadro de períodos: na tela do TCESP essas opções desaparecem ao escolhê-la. A periodicidade dela é **forçada** a `UNICA` em vez de recusada — o formulário esconde o campo, e barrar o que a tela não mostra seria um erro sem conserto pela interface.
- **`quantificavel` deixou de ser coluna.** Era gravado ao lado de `tipo`, e duas fontes para o mesmo fato divergem: dava para ter `QUALITATIVA_NAO_QUANTIFICAVEL` com `quantificavel = true`, e ninguém notava até a aferição pedir um número que a meta não tem. Hoje é derivado (`ehQuantificavel`), no `toDomain`.
- **`MetaPeriodicidade` substituiu a `quantidadePrevista` única.** A aferição é por período; um número só não tinha contra o que ser comparado. O quadro é **substituído por inteiro** na edição, numa transação — como os vínculos da agenda.
- **Os períodos não são digitados: saem da vigência.** É a regra central, e a que erra em silêncio. `gerarPeriodos` os deriva da periodicidade e da vigência **da meta** (que não é a do ajuste), e o servidor recusa quadro que não bata com ela — nem sobrando nem faltando. Faltar período é erro, não omissão tolerada: a aferição do período em branco não teria referência, e ninguém saberia se foi esquecimento.
- **O primeiro e o último período podem ser parciais**, e a numeração é **ancorada no ano civil**. O exemplo do manual: vigência de 01/06, quadrimestral → o primeiro período tem 3 meses (jun–ago) e o último, 1 (maio). O erro da implementação ingênua é contar de 4 em 4 meses a partir do início — nov/dez é o 6º bimestre de 2025, não o 1º de nada. A tela marca o parcial, porque é o que surpreende.
- **"Igual em todos" reparte proporcional aos meses.** Havendo período parcial, repetir o mesmo número não seria "igual" coisa nenhuma: exigiria de um quadrimestre de 3 meses o mesmo que de um de 4. Método do maior resto, como o rateio — as parcelas somam exatamente o total.
- **Mexer na vigência não apaga o que já foi digitado.** Cada período é reencontrado por ano+período; só os que deixaram de existir somem. É a diferença entre corrigir uma data e refazer o cadastro.
- **O período da aferição é uma lista, não um campo livre.** Era `Período (1–15)` — o intervalo do JSON Schema, não o da meta: numa meta quadrimestral só existem 1, 2 e 3, e digitar 7 passava por aqui, passava pelo schema e era rejeitado pelo Tribunal. A lista é recortada pelo **exercício da prestação**, porque a aferição guarda só o número do período, sem o ano: uma meta que atravessa dois exercícios tem um "1º quadrimestre" em cada, indistinguíveis depois de salvos.
- **O qualificador muda a leitura do atingimento**, e são **sete**, como no cadastro do AUDESP: igual a, maior que, maior ou igual a, menor que, menor ou igual a, reduzir em, aumentar em. `> 4 reuniões` com 5 realizadas é meta **cumprida**; `= 4` com 5 é divergência a justificar. Quem responde é `avaliarMeta`, no core — não a tela.
  - **Os cinco primeiros comparam com um patamar; os dois últimos descrevem uma variação**, e a diferença não é de rótulo. Em `REDUZIR_EM`/`AUMENTAR_EM` a quantidade é um **delta** sobre um ponto de partida (a taxa do exercício anterior, o índice de referência) que **não existe no nosso modelo**. Por isso `avaliarMeta` devolve `atingiu: null` neles e a tela escreve "conferência manual": um painel que afirma o que não sabe é pior que um que se cala, e quem assina é a Comissão de Fiscalização.
  - **O desvio tem sinal**, e é o que impede a tela de escrever "faltam 10" quando na verdade sobraram 10 — inversão que apareceria justamente na meta de teto, onde o número já está errado.
  - **Este bloco não é transmitido**, então qualificador novo custa uma entrada no catálogo e um valor no enum; nenhum schema do TCESP precisa aceitá-lo.
- **`npm run verificar:metas`** (103 checagens, sem banco) cobre a geração dos períodos, a validação, a leitura do atingimento e a apuração. O espelho do front é travado por `src/types/meta.test.ts` — inclusive `avaliarMeta` e `apurarMetas`, que existem dos dois lados.

### O dia do início decide se o mês tem período

O manual só exemplifica vigência que começa no dia 1º, então ele nada diz sobre o caso comum: a parceria assinada no meio do mês. O sistema contava **mês a mês**, e um convênio de 29/01/2026 a 28/01/2027 — doze meses de duração — encostava em **treze** meses do calendário: três dias de janeiro de 2026 numa ponta, vinte e oito de janeiro de 2027 na outra.

Os três dias viravam um período indistinguível de um mês inteiro. O estrago não é de tela:

- no **Plano de Metas**, "quantidade igual em todos" dividia a meta por 13 — 32 por mês onde a entidade pactuou ~35 —, e isso em **todos** os meses, não só no de três dias;
- no **Plano de Aplicação**, o valor mensal era replicado em 13 competências e o total **estourava o valor global**, que hoje é pendência `IMPEDE` na conferência da prestação.

E o que decide: **a tela do TCESP gera doze períodos** para essa vigência, de fevereiro/2026 a janeiro/2027 (conferido no cadastro real de um convênio). O plano de metas é confrontado pelo Tribunal em código, nome, **período** e periodicidade.

**A regra (`core/vigencia/mesesEfetivos.ts`): um mês entra quando a vigência cobre a maior parte dos dias dele.** Uma peça só, usada pelos dois lados — `gerarPeriodos` e `janelaDoExercicio` —, porque o mesmo erro aparecia nos dois e consertar um deixaria o outro esperando o próximo usuário.

- **Não é reancorar a contagem na vigência**, e a distinção é o ponto. O período continua sendo a casa do **ano civil** — o 2º quadrimestre é mai–ago, comece a parceria em junho ou não. Por isso o exemplo do manual (vigência de 01/06, primeira periodicidade com 3 meses: junho, julho e agosto) continua valendo **intacto**: ali as pontas caem no dia 1º e no último dia, não há dia solto a decidir, e a regra nova não muda nada. Reancorar mudaria o **número** do período, que é justamente o que o Tribunal confronta.
- **O dia decide a ponta, e só ela.** Não há pro rata dentro do período: 15/03 ocupa a maior parte de março, então março entra **inteiro**.
- **O dia solto não some da execução.** Ele não tem período próprio e é apurado junto do vizinho — que é o que a entidade já faz ao apresentar "29/01 a 28/02" como o primeiro mês. A tela do quadro **diz isso**, porque "a parceria começou em janeiro e o quadro começa em fevereiro" é a dúvida que faz alguém procurar um período que não existe.
- **O empate desempata para lados opostos**, e não é preciosismo: as duas pontas se completam, o que falta numa sobra na outra. O início entra com `>=` e o fim com `>`, então uma vigência de doze meses dá **sempre** doze competências — mesmo quando o mês se parte exatamente ao meio (16/04 a 15/04, com abril de 30 dias). Com o mesmo critério nas duas pontas sairiam onze ou treze.
- **Vigência curta a cavalo, sem maioria em nenhum mês** (30/03 a 02/04), fica no mês de maior presença. Devolver janela vazia deixaria a meta sem período nenhum e o plano sem competência — pior que a aproximação.
- **Vigência invertida devolve o ano cheio**, como antes da regra: é cadastro pela metade, não janela menor.
- Coberto por `verificar:metas` e `verificar:plano`, sem banco, e pelos espelhos em `types/meta.test.ts` e `types/planoAplicacao.test.ts` — com os números do caso real (416 atendimentos repartidos por doze, não treze).

**Consequência no que já está gravado:** meta cadastrada com treze períodos perde o de janeiro na próxima edição, e o total do quadro cai junto — é visível no rodapé "Total", e a redistribuição é do usuário. O mesmo vale para a competência de janeiro de um plano já digitado.

### Atingimento de metas → bloco Desconto

O que liga uma coisa à outra é a definição do próprio TCESP: o **Desconto** é *"a dedução aplicada ao valor de repasse em razão do descumprimento parcial ou integral de metas estabelecidas no plano de trabalho"*. Meta não atingida, portanto, **não é só fato da execução** — é a origem de um bloco que nós transmitimos, e os termos costumam fixar faixas sobre o percentual ("até 10%, comunicação sem penalidade; de 10% a 20%, desconto de 10% da parcela").

- **A apuração é por período, não por meta** (`core/meta/apuracao.ts`). É assim que a meta é pactuada: "250 consultas por mês" são doze julgamentos independentes, e quem falhou em março não deixou de cumprir abril. Uma meta mensal pesa doze na conta; uma quadrimestral, três. Apurar por meta transformaria um mês ruim em 100% de descumprimento.
- **O qualificador é o que torna isso possível.** "250 consultas (≥)" e "entregar a prestação até o dia 20 (≤)" são metas de sentidos opostos; lê-las do mesmo jeito descontaria de quem entregou adiantado.
- **Ordem de precedência na situação:** o `metaAtendida` marcado como **não** vence a aritmética (quem preencheu sabe de coisa que o número não mostra); depois a qualitativa responde por si — e **`CUMPRIDA_PARCIALMENTE` conta como não atingida**, porque a definição do Tribunal fala em descumprimento "parcial ou integral"; por fim a quantificável compara com o previsto do período.
- **Indeterminado fica fora do percentual**, e o denominador é `atingidas + naoAtingidas`. Meta sem previsto cadastrado, e meta de variação (`REDUZIR_EM`/`AUMENTAR_EM`), não foram cumpridas nem descumpridas — jogá-las para qualquer um dos lados mexeria no número que decide o desconto.
- **Nenhuma pendência daqui impede a transmissão**, e é decisão: o documento com meta não atingida é verdadeiro, o §19 não exige justificativa, e **a régua está no termo do ajuste, que o sistema não guarda**. O painel diz que há consequência a conferir; não afirma que há desconto devido — dizer "lance o desconto" seria inventar penalidade.
- **Desconto vazio só vira pendência quando há meta não atingida.** É a condição que salva a regra do pior pecado do painel: desconto é zero na parceria que correu bem, e apontá-lo sempre ensinaria a ignorar a tela. É a única pendência que olha para **dois** blocos ao mesmo tempo.
- **A tela distingue "não atingida" de "sem justificativa" de "divergente"** — esta última é a aferição marcada como atendida com quantidade fora do pactuado. Não é erro (pode haver explicação), mas é o ponto que a fiscalização levanta, e ninguém o veria sem apontar.
- A justificativa passa a ser **exigida pela tela** quando a meta não foi atingida, e cobrada pelo painel de qualquer forma — exigi-la no servidor impediria salvar em duas etapas.

## Execução Técnica — o realizado das metas

`Execução → Técnico`, dentro do portão da parceria. O previsto já foi digitado na celebração (Ajuste → Programas e Metas); esta tela acrescenta **o que aconteceu** em cada período, que é o que a entidade apura mês a mês e hoje guarda em planilha até a prestação.

**Não existe um segundo lugar para o realizado.** O caso de uso não tem tabela própria: grava exatamente nas linhas de `RelatorioAtividadeMeta`, o bloco §19 que é transmitido. Uma tabela paralela daria dois números para o mesmo fato, e a divergência só apareceria no Espelho, na véspera de transmitir.

- **A escrita é delegada a `RelatorioAtividadeUseCases`.** Repetir aqui "quantidade **ou** resultado" e a justificativa obrigatória criaria duas versões da mesma exigência, e a tela técnica aceitaria o que a prestação recusa — descoberto meses depois, pelo contador.
- **A consequência é precisar da prestação do exercício.** Quando ela não existe, a tela diz isso e aponta o caminho, em vez de criá-la sozinha: abrir prestação é ato do módulo de Prestação de Contas, não efeito colateral de uma tela de execução. **O previsto continua à vista** nesse estado — ver o que foi pactuado não depende de haver onde lançar.
- **É upsert, não CRUD.** A tela é um quadro de períodos, não uma grade de registros: quem digita o número de fevereiro não sabe nem precisa saber se já existe linha. Exigir que soubesse devolveria "já existe uma aferição desta meta neste período" para quem só quis corrigir um número. Linha esvaziada **apaga** a aferição — senão corrigir um lançamento errado exigiria ir à tela da prestação.
- **Recurso próprio, `EXECUCAO_TECNICO`**, embora grave em linhas da prestação. Quem apura o atendimento é a equipe técnica da parceria, e dar-lhe `PRESTACAO_CONTAS` daria junto o poder de **transmitir ao Tribunal**. É a mesma separação que a despesa já tem da prestação que a apropria.
- **O juízo "meta atendida" não é feito aqui**, e a tela diz isso. Ele vence a aritmética na apuração que pode virar desconto no repasse, e quem o assina é a Comissão de Fiscalização — não quem digita o atendimento do mês. Esta tela registra o número e a observação do período; o juízo e a justificativa que vão ao Tribunal ficam no Relatório de Atividades da prestação.
- **Os exercícios ofertados saem da vigência das metas**, não de um intervalo fixo. Oferecer 2020–2030 convidaria a lançar num ano em que a parceria não existe, e o quadro apareceria vazio sem dizer por quê.
- **A situação de cada período é calculada por `avaliarMeta`**, o mesmo espelho que a aba da prestação usa — inclusive o `atingiu: null` das metas de variação (`REDUZIR_EM`/`AUMENTAR_EM`), que viram "conferir" em vez de um verde inventado.
- **As gravações são em série**, não em paralelo: doze períodos de uma vez são exatamente a rajada que o teto de 300 req/min existe para conter.
- **O quadro se refaz do servidor depois de salvar**, e não do que foi digitado — mesmo cuidado do `key` no Plano de Aplicação, pela mesma razão: o que a tela mostra tem de ser o que **ficou** gravado.

## Execução dentro do Ajuste

`ExecucaoLayout` é um **portão**, não um filtro: sem parceria escolhida não há tela de Execução. Receita, despesa e pagamento nasciam soltos e só ganhavam ajuste quando alguma prestação os apropriava — o que deixava a despesa de uma parceria entrar na prestação de outra, sem que nada acusasse: os totais fecham.

- **Portão, e não filtro em branco.** Um seletor opcional que começa mostrando tudo convidaria a lançar sem dono, que é o que se quer eliminar. A tela de entrada é a própria lista de parcerias, com busca por código, entidade e objeto.
- **O ajuste fica à vista** (`FaixaAjuste`), pela mesma razão do seletor de órgão do suporte: lançamento no ajuste errado é indistinguível de lançamento certo até alguém conferir nota por nota. E a troca é um clique — dificultá-la empurraria a pessoa a lançar no ajuste que está aberto.
- Guardado em `localStorage` **com o órgão na chave**, e revalidado contra a lista: o suporte troca de cliente, e o ajuste do anterior não existe no novo — sem isso a Execução abriria filtrando por um id órfão e mostrando tudo vazio sem explicar por quê.
- **Rota de layout, não provider global:** quem nunca entra na Execução não paga a consulta dos ajustes, e o contexto não existe onde não significa nada.

### A lista de contas tinha escapado do portão

`ExecucaoLayout` é um portão por parceria, mas o seletor de **Conta bancária** de Receitas e Pagamentos trazia as contas de **todas** as parcerias do órgão. Lançando receita do convênio 01 apareciam as contas do 02 — e escolher a errada é indistinguível de acertar até alguém conferir extrato por extrato. É exatamente o erro que o portão existe para impedir.

`GET /contas-bancarias` passou a aceitar `ajusteId`, e as duas telas o enviam a partir do contexto da Execução. (A Despesa não entra: nota fiscal não tem conta bancária.)

- **O recorte é por duas chaves, e a segunda não é redundância.** `AjusteContaBancaria.contaBancariaId` é o vínculo direto — mas é **opcional**: as contas que o ajuste declarou antes do cadastro central existir têm só banco, agência e número soltos. Casar só pelo id esconderia justamente as contas dos ajustes antigos, e o usuário veria lista vazia num ajuste que declara contas, sem nada explicando. A segunda chave é `chaveDaConta`, a mesma da conciliação: o cadastro traz `1236559` onde o ajuste trouxe `123655-9`, e a agência vem `0001` de um lado e `1` do outro.
- **Ajuste sem conta declarada devolve vazio, e não a lista inteira** — o **contrário** da conciliação, de propósito. Lá se *lê* um extrato, e esconder tudo deixaria o usuário sem explicação; aqui se *grava*, e oferecer a conta de outra parceria é precisamente o erro. Desde que toda fonte exige conta, o conserto é uma edição do Ajuste.
- **O recorte é do servidor.** Filtrar na tela seria sugestão: a rota continuaria respondendo a lista inteira a quem a chamasse direto.
- **Lista vazia não quer dizer "nenhuma conta cadastrada".** As duas telas diziam isso, e era mentira: a lista é recortada pelo ajuste, então vazia significa que *aquela parceria* não declara conta nenhuma do cadastro. A frase antiga mandava cadastrar de novo uma conta que já existe — e a lista continuaria vazia depois disso. Hoje as duas apontam para o dossiê do Ajuste, que é onde se conserta. Encontrado em dado real: um ajuste declarando quatro contas de agência `9999` que não existem no cadastro, ao lado de outro cujas três declaradas casavam certinho.
- A conta já gravada no lançamento **continua na lista** mesmo fora do recorte, pela mesma razão de sempre: abrir um registro antigo mostraria o campo em branco e salvar apagaria o vínculo em silêncio.

### A classificação da despesa sai do plano da parceria

O campo **Categoria de Despesa AUDESP** oferecia as **88** categorias da tabela oficial, e a entidade só pode executar as que o Plano de Aplicação prevê. O servidor já recusa a nota fora do plano (`conferirNoPlano`) — mas só na **apropriação**, meses depois de alguém ter escolhido uma das 88. Oferecer todas era convidar ao erro que a conferência depois aponta.

- **A lista nasce recortada pelo plano daquela parceria.** Mesmo princípio do "Item da Proposta", que o usuário já reconhecia como filtrado.
- **Plano sem categoria AUDESP declarada oferece todas**, pelo mesmo critério do `conferirNoPlano`: plano importado antes de o campo existir não tem nenhuma, e barrar tudo trancaria quem já opera para proteger de um erro que não se sabe se existe. A dica diz qual dos dois casos é.
- **A categoria já gravada permanece na lista**, mesmo fora do plano — abrir uma nota antiga com o campo em branco e salvá-la trocaria a classificação em silêncio. Mesma decisão da conta bancária inativada.
- **Quem barra de fato continua sendo o servidor.** O recorte da tela é prevenção; a nota rateada não tem ajuste único, e é na apropriação que a regra se aplica com a prestação à vista.

**E o "Item da Proposta" não era filtrado coisa nenhuma.** `rubricasDoOrgao()` varria **todos** os ajustes do órgão: lançando no convênio 01 apareciam as rubricas do 02. Era a mesma família de erro da lista de contas bancárias, e passou despercebida porque a tela *parecia* recortada. `GET /despesas/rubricas` passou a aceitar `ajusteId` — que a tela sempre envia, porque vive dentro do portão — e a devolver a categoria AUDESP de cada rubrica, que é o que alimenta o recorte acima. A consulta parte do `Ajuste`, raiz de tenant, pela razão de sempre.

### O recorte por conta chegou à conciliação e à disponibilidade

Uma parceria costuma ter **uma conta por fonte de recurso**, e o extrato é sempre de **uma só**.

- **`GET /conciliacao` aceita `contaBancariaId`.** Sem ele, o movimento das três contas do convênio era confrontado com o extrato de uma delas, e o que não casava parecia pendência. "Todas" continua sendo o padrão, porque é o que responde *"sobrou alguma coisa em qualquer conta?"*.
- **O recorte vale também para os candidatos e para os pendentes** — a sugestão de conciliação e a lista "lancei e o banco não confirmou". Recortar só as linhas do extrato deixaria a outra metade da tela respondendo a outra pergunta.
- **A comparação é por dígitos**, pela mesma `chaveDaConta` do `ehDoAjuste`: o cadastro grava `1236559` onde o lançamento gravou `123655-9`, e a agência vem `0001` de um lado e `1` do outro. É filtro **em memória**, de propósito — um `where` literal perderia exatamente as linhas que a conciliação existe para encontrar.
- **Pagamento em fundo fixo fica fora do recorte por conta**: ele nunca apareceria num extrato bancário.
- **Conta inexistente não recorta nada**, como o ajuste sem conta declarada: mostrar demais é recuperável olhando, mostrar de menos não é.
- **Trocar de parceria limpa a escolha** — a conta da anterior não existe aqui, e manter o id filtraria por algo que a lista não mostra.

Na **Disponibilidade** da prestação, os quatro campos de identificação (banco, agência, conta, tipo) eram digitados à mão, e o schema exige que o saldo seja **único por banco+agência+conta+tipo**: um dígito a mais na agência criava uma segunda "conta" que o Tribunal lê como outra. Um seletor copia os quatro do cadastro da parceria — o mesmo cadastro que o extrato encontra na conciliação, então os números batem. **A digitação continua disponível**: a conta pode ter sido encerrada ou nunca ter entrado no cadastro, e o saldo do exercício precisa ser declarado de qualquer forma. Os dois campos de saldo passaram a dizer **de que data** é o número (31/12 do exercício, como o manual manda) — era a dúvida que levava a lançar o saldo de hoje.

### "Mês 12" não é dezembro

O descritor da prestação mostrava `Ano 2026 · Mês 12` e nada mais, e a leitura natural é que dezembro foi escolhido entre doze opções — então se procurava onde escolher o período de envio. Não há onde: a Fase V recebe **uma prestação anual e consolidada**, e `mes = 12` é o descritor dela. A tela passa a escrever `12 — anual (consolidada)` e a mostrar o **período coberto**. A necessidade real de fechamento mensal é atendida por `Relatórios → Despesas do período`, que já pede de/até.

### A folha de pagamento é despesa aqui dentro e não é documento fiscal lá fora

A síntese das regras é expressa:

> **Folha de pagamento:** não tem documento fiscal. Vai **só no bloco Pagamentos**, pelo valor líquido, com número `9999`. **Não** registrar folha em Documentos Fiscais nem inventar número fictício.

O sistema fazia o **pagamento** certo (a opção *Folha de pagamento (nº 9999)* existe desde sempre) e não tinha onde pôr a **despesa** — que existe: ela consome o plano, aparece nos relatórios e sai do extrato. O resultado em produção foi o previsível: a folha lançada como nota com número inventado (`Folha Abril 2026`) e **o CNPJ da própria entidade como credor**, porque o formulário exigia um. E, como o pagamento era feito pela opção 9999, a despesa ficava eternamente em aberto — o sintoma que o usuário relatou.

`DocumentoFiscal.folhaPagamento` faz as duas coisas serem verdade ao mesmo tempo:

- **Aqui dentro ela é despesa**, com o número que o operador reconhece, entrando no plano, nos relatórios e na conciliação como qualquer outra.
- **Lá fora ela não existe como documento fiscal**: o montador a **filtra** de `documentos_fiscais`. A exclusão acontece na montagem, e não deixando de lançá-la — o documento transmitido é o único lugar em que ela não deve aparecer.
- **O pagamento dela sai com `9999` e sem credor.** `folha` deixou de ser "pagamento sem nota" e passou a ser "sem nota **ou** nota marcada como folha": para o Tribunal os dois são a mesma coisa.
- **O credor deixa de ser exigido, e só nela.** Exigi-lo era o que obrigava a inventar um — e o que se inventa é sempre o da própria entidade, que é a pior resposta possível: a entidade vira fornecedora de si mesma.
- **O que se grava é a ausência**: `credorNumeroDoc` vazio, que é a verdade. O `credorTipoDoc` fica com um valor inerte porque a coluna é obrigatória, e nada o lê na folha — o montador nem chega perto dela. A chave de duplicidade continua útil: duas folhas com o mesmo número no mesmo órgão ainda colidem.
- **`credorNome` vira "Folha de pagamento"** quando não informado: a grade mostra essa coluna, e vazia faria a linha parecer cadastro pela metade.
- Na lista de vínculos do Pagamento ela se chama **"Folha — …"**, não "Doc. nº …": chamá-la de documento é o que levou a inventar um número de nota.
- **A conferência deixa de acusar "nenhum documento fiscal" quando tudo é folha.** O bloco vazio passou a ser possível e **correto** numa entidade cuja despesa é toda de pessoal; acusá-lo mandaria lançar uma nota que não existe — o costume que a marca veio desfazer. A pergunta é feita aos **pagamentos**, que é onde a folha aparece: há pagamento e todos são folha, o vazio se explica. Basta um pagamento de nota para a pendência voltar, e `verificar:conferencia` trava os dois lados.

**Falta, e é da operação:** as folhas já lançadas como nota precisam ser remarcadas (ou reexcluídas e relançadas). Enquanto não forem, vão ao Tribunal como documento fiscal com número inventado e a entidade como credora.

### O saldo da disponibilidade sai dos lançamentos

O manual fixa o saldo na **data final do período** — 31/12 do exercício, não o de hoje —, e os quatro campos de identificação mais os dois saldos eram digitados de cabeça. O número do **contábil** já existe no sistema: o que entrou pela conta menos o que saiu por ela.

- **É sugestão, não preenchimento.** Aparece ao lado do campo, com um botão que a aplica, e mostra de que ela é feita (entradas, saídas, quantos lançamentos). Preencher sozinho um número que vai para documento assinado pelo dirigente seria trocar o erro de digitação por um erro sem autor.
- **O bancário continua vindo do extrato**, e de propósito. Os dois são campos distintos no schema justamente porque podem divergir, e a diferença é o que a conciliação existe para explicar: preencher os dois com o mesmo número faria o documento afirmar uma conciliação que ninguém fez. (Capturar o saldo do OFX segue na fila — é o item do CONCILIANDO.)
- **A lista parte das contas declaradas no ajuste**, não dos lançamentos: conta sem movimento precisa aparecer com zero, porque saldo zero é informação e conta que some do quadro parece esquecimento.
- **O agrupamento é por `chaveDaConta`**, a mesma da conciliação — agrupar por texto cru partiria a mesma conta em duas, porque o lançamento grava `123655-9` onde o cadastro grava `1236559`.
- **O ponto de partida é zero**, e isso é uma suposição: a conta de uma parceria nasce para ela e recebe o primeiro repasse zerada. Numa conta que já tinha saldo o número sai menor que o real — mais uma razão para ser sugestão, e não preenchimento.

### A nota rateada é de vários ajustes

`DocumentoFiscal.ajusteId` é **nulo quando a nota é rateada**, e isso não é omissão: ela pertence a todas as parcerias do quadro, e quem diz quais é o `rateioId`. Gravar uma delas escolheria um dono arbitrário para uma despesa que não tem dono único; duplicar a nota por ajuste faria o mesmo documento fiscal existir várias vezes — o que o `@@unique` de número+credor existe para impedir.

Por isso a listagem por ajuste tem **dois braços**: a nota lançada *para* o ajuste, e a nota rateada cujo quadro *o inclui*. Sem o segundo, a despesa da sede sumiria de todo mundo.

### O que ficou de fora, e por quê

- **Guias de Recolhimento** não entrou no portão. A guia é **do órgão**: um DARF de IRRF de maio recolhe retenções de várias notas e de vários ajustes, e sua identidade no schema é `órgão + tipo + competência`. Recortá-la por parceria criaria uma guia que não existe.


### Toda fonte de recurso precisa de conta bancária

O recurso é alocado **por fonte**, e cada fonte tem conta própria — é assim que se prova, no extrato, que o dinheiro federal não pagou o que era do municipal.

O sistema já checava **um** dos sentidos: toda conta declara uma fonte, e ela tem de estar entre as do ajuste. **Faltava o contrário**: dava para declarar as fontes 1, 2 e 5 e cadastrar conta só para a 1 — o ajuste passava inteiro, com duas fontes sem onde receber.

Encontrado em dado real: um ajuste com **três fontes e quatro contas, todas sem fonte** — contas cadastradas antes da regra da fonte existir.

- **Bloqueia ao salvar o ajuste** (`validarAjuste`), e não só na conferência: a fonte sem conta é defeito do **cadastro**, e o cadastro é onde se conserta. Deixar passar aqui empurraria a descoberta para meses depois, na prestação.
- **E vira pendência `IMPEDE` na conferência da prestação.** Diferente do Plano de Aplicação, aqui **não há "vazio legítimo"**: a fonte foi *declarada pelo próprio ajuste*; se ela existe, precisa de onde receber. Por isso não há o equivalente ao `SEM_PLANO`.
- **Conta sem fonte não cobre fonte nenhuma.** É o caso achado em produção, e tratá-la como cobertura esconderia exatamente o furo que a regra existe para fechar. Ela já é recusada por outra regra (`Conta bancária X: informe a fonte`), então o ajuste antigo pede as duas coisas na primeira edição — e é a mesma decisão de não deixar registro meio preenchido para sempre.
- **A grade das Contas Bancárias mostra a quem cada conta serve** (coluna `Ajustes`, **só leitura**). Era o que faltava depois dessa decisão: se o vínculo não se declara ali, olhando o cadastro não havia como saber a que parceria a conta pertence. A coluna responde sem abrir o segundo caminho de escrita. **"Nenhum" é informação, não vazio** — conta sem ajuste não aparece nas telas de Execução de parceria alguma, e é justamente o caso que alguém precisa enxergar.
- **"Está em uso?" passou a ser a mesma pergunta da coluna**, pela mesma função (`ajustesDaConta`). A guarda da exclusão consultava só `contaBancariaId` e deixava passar exatamente as contas dos ajustes antigos, que se ligam pelos dígitos: a grade diria "usada no 01/2026" e a exclusão a apagaria assim mesmo. A mensagem agora diz **quais** ajustes. Coberta por `verificar:ofx`, junto do `ehDoAjuste` — é a mesma chave, e mudá-la muda as duas leituras.
- **A leitura dos vínculos parte do `Ajuste`, nunca de `AjusteContaBancaria`.** O ajuste é raiz de tenant e sai recortado pela extension; a tabela de vínculo não é raiz, e consultá-la direto traria os vínculos de todos os órgãos — a grade mostraria código de ajuste alheio ao lado da conta de quem está olhando, e nada acusaria. Os vínculos só vão na resposta com `?vinculos=true`: os combos não têm o que fazer com eles.
- **O vínculo conta↔ajuste continua sendo declarado do lado do Ajuste** (`Fontes de Recursos e Contas`), e não no modal de Nova Conta. Um segundo caminho de escrita seria armadilha: `atualizar` do ajuste faz `deleteMany` nas contas e recria do formulário, então vínculo criado pelo cadastro da conta seria **apagado em silêncio** no próximo "Salvar" de um formulário já aberto.
- **Os fixtures de integração precisam declarar a conta.** `tests/prestacao.test.ts` e `tests/execucaoPorAjuste.test.ts` criam o ajuste pela API, e a regra nova passou a recusá-lo com 422 — a suíte **pula** sem `DATABASE_URL_TEST`, então a quebra só apareceu na CI, dois commits depois. Validação nova no cadastro é sempre também uma mudança nos fixtures.
- `fontesSemConta` é pura e fica no core, usada em três lugares (validação, conferência e — quando houver — a tela). Coberta por `verificar:plano` e `verificar:conferencia`, sem banco, inclusive o acordo de número da frase: plural errado numa mensagem de bloqueio faz o aviso parecer defeito.

## Plano de Aplicação — o anual sai da vigência

Aba **Plano de Aplicação** no dossiê do Ajuste, modo "Digitar (modelo padrão)". Informa-se **um valor mensal por rubrica** e o servidor o expande nas competências do exercício.

**A expansão era `1..12` fixa, e isso está errado no caso mais comum de todos: o ajuste assinado no meio do ano.** Um convênio de 01/06/2026 a 31/05/2027 tem **sete** competências em 2026 e **cinco** em 2027. Gravando doze em cada, o plano declarava mais que o pactuado: o total do exercício não batia com o valor global do ajuste, e a conferência "execução × plano" comparava a despesa real contra um teto que não existe.

- **`janelaDoExercicio` é pura e fica no core**, coberta por `npm run verificar:plano` sem banco — o número de meses **multiplica dinheiro**, e errá-lo não quebra tela nenhuma.
- **Sem vigência cadastrada, o ano é cheio.** Ajuste antigo pode não ter as datas, e a regra nova não pode trancar quem hoje consegue salvar.
- **Exercício fora da vigência é recusado**, não tratado como plano menor: é um plano de um ano em que a parceria não vigora. A tela avisa antes de digitar trinta rubricas para levar o erro no fim.
- A tela **só mostra a faixa do período quando o ano é parcial**. Aviso que se repete em toda tela deixa de ser lido; o multiplicador diferente de doze é que precisa de explicação.
- Espelhada em `types/planoAplicacao.ts` porque a tela calcula o anual **enquanto se digita** — e travada por `planoAplicacao.test.ts`, com os mesmos números dos dois lados. Divergindo, a tela promete um anual e o servidor grava outro.

### O total do plano tem de fechar com o valor do ajuste

O plano é digitado **mensal** e somado **anual** — e confundir as duas colunas multiplica o plano pelo número de competências sem nada parecer errado. Um ajuste de R$ 1,5 mi recebeu um plano de R$ 12 mi, e os dois números são plausíveis olhando para a tela. É a conferência que ninguém faz à mão.

**Três camadas, e a escolha de cada uma vem de uma frase do usuário:** *"o Plano de Aplicação usualmente é feito em várias etapas"*. Barrar a cada gravação tornaria impossível salvar o trabalho pela metade — a pessoa perderia o que digitou ou inventaria números para passar pela validação, que é pior que não validar.

| Onde | O quê | Por quê ali |
|---|---|---|
| Tela do Plano | **alerta**, enquanto se digita | o erro é de confundir coluna; descobri-lo ao salvar faria digitar trinta rubricas para levar o aviso no fim |
| Ajuste → "Enviado" | **bloqueio** | é o momento em que o cadastro deixa de estar em elaboração |
| Conferência da prestação | **pendência `IMPEDE`** | é o que vai ao Tribunal |

- **A base não é o `valorGlobal` cru.** `TermoAditivo` tem `valorAcrescido` e `valorSuprimido`; comparar contra o valor original acusaria de errado justamente o ajuste aditivado — o caso em que o plano **precisa** mudar. `valorGlobalEfetivo` é derivado no servidor e exposto no ajuste: a tela do Plano não carrega os aditivos, e duas contas para o mesmo número divergiriam.
- **A soma é de todos os exercícios, não de um.** O valor global cobre a vigência inteira, e uma vigência de 01/05/2026 a 30/04/2027 atravessa dois exercícios. Conferir ano a ano compararia contra um teto que o ajuste não declara — ele não diz quanto cabe a 2026 e quanto a 2027.
- **Plano inexistente não vira pendência nem bloqueio.** O plano é opcional hoje, e cobrá-lo trancaria quem opera há meses sem ele — ruído em vez de aviso, que é o único defeito que um painel de pendências não pode ter. O que se aponta é o plano que **existe e não fecha**: aí não é estado legítimo, é conta errada. `verificar:conferencia` reprova explicitamente quem acrescentar `SEM_PLANO` à lista.
- **O bloqueio é só na virada** para "Enviado", não enquanto permanece enviado: um ajuste já marcado cujo plano fique divergente por outro caminho não pode ficar impossível de editar, com o usuário sem nenhuma tela por onde sair.
- **`SEM_PLANO` é separado de `A_MENOR`**, e não é preciosismo: quem não cadastrou nada precisa ouvir "cadastre o plano"; quem cadastrou menos precisa ouvir *quanto* falta — e lê a primeira mensagem como se o trabalho dele tivesse sumido.
- **Entrada não-finita vira zero.** Sem isso um `undefined` produzia `NaN`, e **toda** comparação com `NaN` é falsa: a cascata caía no último ramo e acusava de "a maior" quem não tem plano nenhum. Foi o `verificar:conferencia` que mostrou, reprovando quatro casos de uma vez.
- **Até R$ 1,00 de diferença é arredondamento e confere** (`FOLGA_ARREDONDAMENTO`). O plano é digitado mensal com centavos; um anual que não se divide por doze não tem mensal exato, e o total sai centavos acima ou abaixo sem como acertar pela tela (caso real: R$ 0,03 em R$ 23,2 mi). Exigir o centavo deixava um aviso permanente e impossível de resolver. A tela mostra a diferença em cinza, sem alerta; o erro que a conferência existe para pegar erra em milhões.
- A frase exibida (`explicarPlano`) fica no core porque são **três** lugares que a mostram; três textos para o mesmo fato divergiriam, e o usuário leria duas explicações do mesmo número.
- Coberto por `verificar:plano` e `verificar:conferencia`, sem banco, e pelo espelho em `src/types/totalDoPlano.test.ts` — com os mesmos números do caso real (R$ 12 mi contra R$ 1,5 mi).

### A ordem das rubricas é do usuário, e estava sendo jogada fora

O plano é gravado **uma linha por rubrica e mês**, e a leitura ordenava por `categoria, subcategoria` — alfabético. O quadro digitado na ordem do plano de trabalho (1. Recursos Humanos … 7. Combustível … 16. Outras Despesas) voltava da **primeira leitura depois de salvar** como "Combustível, Gêneros Alimentícios, Materiais Médico-Hospitalares…", e quem conhecia o documento de cor tinha de relê-lo noutra ordem.

- **Não dá para deduzir a ordem do modelo de 16 seções**, e é por isso que virou coluna (`ordem`). A rubrica é **livre** — o modelo é semente, cada entidade apresenta o plano do seu jeito. Reconhecer a categoria pelo nome acertaria em quem usa o padrão e erraria em quem não usa, que é justamente quem mais precisa da ordem preservada.
- **Derivada no servidor, nunca enviada pelo cliente.** Aceitar um `ordem` do payload permitiria gravar uma ordem que a tela não mostra, sem nada acusar — a mesma decisão do percentual do rateio e da fonte de recurso da conta bancária.
- **A numeração fica no repositório**, não nos casos de uso: são seis caminhos que gravam (digitado, CSV e cópia de exercício, vezes plano e cronograma), e pôr a regra em cada um é confiar em que ninguém esqueça no sétimo. Mesmo argumento das extensions de auditoria e tenant.
- **Todas as linhas de uma rubrica compartilham o número.** Numerar linha a linha espalharia os doze meses da mesma categoria pelo quadro.
- **O alfabético continua, como desempate.** Linha anterior à coluna tem `ordem = 0` e cai exatamente na ordem de antes: plano que ninguém salvou de novo **não se mexe sozinho**. É o que torna a migração silenciosa em vez de surpreendente.
- **O Cronograma recebeu o mesmo par**, e não por simetria: ele é o plano fracionado pelos meses. Ordenando diferente, a mesma rubrica apareceria em posições distintas nas duas telas.
- Coberto por `npm run verificar:plano`, sem banco.
- **Faltava o par da coluna: reordenar.** A migração silenciosa (linha antiga com `ordem = 0` caindo no alfabético) dependia de o usuário salvar de novo para o quadro assumir a ordem digitada — e o formulário **não tinha como reordenar**, então "salve de novo" só servia a quem redigitasse as dezesseis seções. As setas ↑↓ na categoria e na subcategoria são a resposta definitiva.
  - **Setas, e não arrastar.** A ordem vai para o banco e é a que o usuário reconhece no documento impresso; arrastar é gesto que se dispara sem querer — mesmo argumento do `podeArrastar` da Agenda. E seta funciona com teclado, o que arrastar não dá de graça.
  - Desabilitada no extremo em vez de escondida: botão que some faz a coluna mudar de largura a cada linha, e o olho persegue o movimento.
- **`npm run plano:ordem` é o atalho, não a regra.** Numera os planos já gravados pela ordem do modelo de 16 seções, para quem o segue não ter de redigitar. Simula por padrão (`-- --executar` grava). Duas recusas deliberadas: **não toca em ajuste que já tem ordem** (seria desfazer escolha feita à mão), e **numera todas as rubricas, não só as reconhecidas** — numerar só as do modelo deixaria as demais em `0`, que ordena *antes* de `1`, e as categorias próprias da entidade saltariam para o topo. O reconhecimento é pelo nome, então erra em quem renomeou: por isso é atalho, e as setas continuam sendo a resposta.

### Uma subcategoria, mais de uma classificação AUDESP

O item 1.2 "Benefícios" é vale-alimentação **e** vale-transporte, e o AUDESP os recebe como duas linhas com o mesmo código, cada uma com seu valor. O banco já aceitava (não há chave única em `PlanoAplicacaoItem`); quem fundia as duas era a tela, que agrupava por subcategoria ao reabrir — salvar de novo apagava a segunda.

- **No formulário, cada subcategoria tem uma lista de classificações**; o **+** da linha acrescenta outra, que aparece logo abaixo com o mesmo número do item. Ao gravar, vira uma linha do plano por classificação.
- **A mesma classificação duas vezes na mesma subcategoria é recusada** (tela e servidor): é a mesma linha partida, e gravaria o mês em dobro.
- `rubricasDoOrgao` distingue também pela classificação, senão o recorte de categorias da Despesa perderia a segunda. O Cronograma **soma** as classificações do mês antes de tomar o maior mês.
- Coberto por `tests/planoClassificacoes.test.ts`, sem banco.

### O documento do plano, para a prefeitura validar

Botão **Gerar PDF** na aba do plano → `/cadastro/ajustes/:id/plano-aplicacao` (`PlanoAplicacaoDocumento.tsx`), impresso pelo navegador. É o papel que a entidade gera no início da parceria e a cada aditamento e encaminha à prefeitura, que cadastra o plano no Audesp — por isso traz o que aquela tela pede: rubrica, Categoria de Despesa AUDESP e valor por competência, um quadro por exercício, com subtotal por categoria.

- **Lê o mesmo `/plano-aplicacao` da conferência**, sem consulta própria, e fecha contra o mesmo `valorGlobalEfetivo` com o mesmo `conferirTotalDoPlano` — o papel não pode aprovar um número que o sistema não confere.
- **Paisagem** (`@page` só enquanto a página está montada): doze competências não cabem em retrato com letra legível.
- A ordem é a do plano de trabalho (`ordem`); a subcategoria com duas classificações repete o número do item, como na digitação.
- Assinaturas em branco (entidade e gestor do órgão): são de quem assina na data, não do cadastro.

### O formulário abria zerado sobre um plano gravado

`PlanoDigitado` semeia o estado no `useState` inicial, **uma vez só**, e era montado antes de o plano chegar da API. A lista chegava depois e o formulário nunca a via: abria com o modelo em branco sobre um plano que estava salvo — e a grade logo abaixo mostrava os valores, o que fazia parecer que o formulário os tinha perdido.

A correção tem duas metades, e as duas importam: a aba **só monta o formulário depois de carregar**, e passa um `key` derivado do que foi carregado. Sem o `key`, depois de salvar o formulário continuaria mostrando o que foi digitado em vez do que **ficou** gravado. **O Cronograma tinha o mesmo defeito, pela mesma causa**, e recebeu o mesmo par.

## Conciliação — os dois lados

**Desde 12/2026 o par é de muitos para muitos** (`ConciliacaoGrupo`, regra em `core/conciliacao/grupo.ts`). Um grupo junta uma ou mais linhas do extrato com um ou mais pagamentos/receitas — a TED que paga duas notas, a folha paga em vários PIX — e **só se grava com as somas iguais no centavo** (extrato com sinal = receitas − pagamentos). Não existe lançamento de "ajuste" para fechar diferença. A tela é de duas colunas (sistema × extrato) com painel de soma; a sugestão 1:1 continua, e "Conciliar todas as sugeridas" confirma as que estão na tela, com o servidor **recalculando** cada sugestão antes de gravar. `criarGrupo` reconfere tudo dentro da transação (`updateMany` só alcança o que ainda está livre) para o mesmo débito não cair em dois pares. Desfazer desfaz o par inteiro. A migração `20261203190000_conciliacao_grupos` copiou as conciliações 1:1 antigas para grupos antes de remover `pagamentoId`/`receitaId` do extrato. O texto abaixo descreve a tela anterior e vale para o raciocínio, não para os nomes.

### Transferência entre contas (BB Rende Fácil)

O Banco do Brasil aplica sozinho o saldo da corrente e resgata quando entra um débito: no extrato, dezenas de linhas "BB RENDE FÁCIL" por mês que não são pagamento nem receita. Ficavam pendentes para sempre, ou eram "ignoradas" — o que tirava da tela sem dizer para onde o dinheiro foi. `TransferenciaConta` (Execução → Financeiro → **Transferências entre Contas**, recurso `EXECUCAO_TRANSFERENCIAS`; regra em `core/transferencia/transferencia.ts`).

- **Não é receita nem despesa e não vai ao Tribunal** — mas muda o saldo de cada conta, e a Disponibilidade é por conta **e tipo**. A sugestão de saldo contábil (`saldosSugeridos`) passou a agrupar por conta + tipo e a contar a transferência como saída numa e entrada na outra. Antes a corrente e a aplicação de mesmo número eram somadas numa linha só.
- **O sentido (aplicação/resgate/entre contas) não é coluna**: sai do tipo das duas contas.
- **Só entre contas do cadastro que a parceria declara, e da mesma fonte.** Dinheiro que sai da parceria é despesa ou devolução; fontes diferentes não se misturam (conta sem fonte não desempata contra). `contasCadastroDoAjuste` casa por id ou por dígitos **+ tipo** — corrente e aplicação têm o mesmo número.
- **Dois pares possíveis** (`grupoOrigemId`, `grupoDestinoId`): a saída se concilia no extrato da origem, a entrada no do destino. No grupo entram como `TRANSF_SAIDA` (−) e `TRANSF_ENTRADA` (+); o mesmo id pelos dois lados no mesmo par é recusado, e o lado só casa com extrato da **sua** conta. Na coluna do sistema, com conta escolhida, o lado é filtrado **pelo id** da conta — por dígitos, saída e entrada apareceriam juntas no extrato da corrente.
- **O caminho comum é o atalho da Conciliação**, não a aba: marcar as linhas (o botão "Marcar aplicações/resgates" seleciona as que `pareceTransferencia` reconhece), "Lançar como transferência", escolher a outra ponta. `POST /conciliacao/transferencias` cria as transferências **e** os pares numa transação só; débito sai da conta do extrato, crédito volta para ela. A conta do extrato é a do filtro, ou a deduzida dos dígitos (`contaDaLinha`, que prefere a corrente). Entra pelo recurso da Conciliação: cria só o que o banco já testemunhou.
- **Conciliada não muda data, valor nem conta, e não se exclui** — desfaz-se o par antes. A descrição continua editável.
- **Rendimento não é transferência**: é receita (aplicações financeiras, pode ser negativa) e se lança em Receitas. `pareceTransferencia` não reconhece "rendimento", de propósito.
- Coberto por `tests/transferencia.test.ts` e `tests/conciliacaoGrupo.test.ts` (sem banco) e por `tests/transferenciaConciliacao.test.ts` (o caminho inteiro, com Postgres).

### A tela de antes

A tela nasceu olhando **do banco para dentro**: "esta linha do extrato tem par?". É a metade que a importação do OFX responde — e, antes dela, a aba "A conciliar" abria vazia dizendo *"nenhum extrato importado"*, como se não houvesse nada a conciliar quando havia dez pagamentos esperando.

A outra metade é **"o que lancei e o banco ainda não confirmou?"**, e ela vale desde antes de existir extrato. Um pagamento que nunca aparece no extrato é ou lançamento que não aconteceu, ou débito que não saiu — as duas coisas que a conciliação existe para descobrir.

- **Sem consulta nova.** `candidatosPagamento` e `candidatosReceita` já respondiam "lançamentos sem conciliação no período", porque é disso que a sugestão precisa; passaram a servir também à tela, via `ConciliacaoUseCases.pendentes`.
- **Janela própria, e enunciada.** O filtro da tela nasce vazio, e para o extrato isso significa "tudo" — comportamento que não muda, porque linha de três meses atrás ainda pendente precisa aparecer. Mas varrer todos os pagamentos do órgão desde sempre não responde a uma pergunta do mês corrente, então a seção usa os **últimos 90 dias** enquanto ninguém escolher, e diz isso no título: período implícito que não se enuncia vira número que ninguém sabe interpretar.
- **Só na aba "A conciliar".** Nas outras o recorte é sobre linhas do extrato ("conciliados", "ignorados"), e uma lista de lançamentos ali não responderia ao filtro escolhido — viraria ruído fixo no rodapé de toda aba.
- **A tabela não tem ação, e é deliberado.** Conciliar exige os dois lados; marcar dali seria afirmar que o banco confirmou algo que o extrato não mostra — exatamente a afirmação que a conciliação existe para não deixar ninguém fazer.
- **A janela padrão é o exercício, e a primeira versão errou nisso.** Era "últimos 90 dias" — em setembro, uma janela que começa em julho, escondendo por completo os pagamentos de maio e junho. A tela abria vazia parecendo que a funcionalidade não existia. O exercício é a unidade do resto do sistema: a prestação é anual, o plano é por exercício, e a conciliação existe para fechar o ano.
- **A seção aparece mesmo vazia.** Escondê-la fazia a tela mentir por omissão — o usuário lia "nenhum extrato importado" e concluía que nada havia sido feito. Dizer "procurei no exercício X e não achei" é verificável; o silêncio não é.

### Dentro do ajuste

A conciliação entrou no portão da Execução, e o recorte tem **duas naturezas diferentes**:

- **Lançamentos e candidatos → por `ajusteId`**, exato. É o que impede um débito do banco de ser sugerido contra o pagamento de **outra** parceria — mesma família de erro do teto da nota rateada.
- **Linhas do extrato → pelas contas declaradas no ajuste.** O extrato não tem ajuste: guarda banco, agência e conta por extenso, porque é do banco e existe mesmo que a conta saia do cadastro depois.

**A comparação é por dígitos** (`ehDoAjuste`, no core), e essa é a decisão que carrega peso: o OFX traz `123655-9` onde o cadastro traz `1236559`, e a agência vem `0001` num lado e `1` no outro. Comparação literal daria "não é deste ajuste" para o extrato inteiro — e a tela ficaria vazia sem dizer por quê, que é **exatamente o modo de falhar que esta tela já teve uma vez**. Coberta por `verificar:ofx`, sem banco.

**Ajuste sem conta declarada vê tudo.** Recortar por um conjunto vazio deixaria o usuário sem conciliação e sem explicação: mostrar demais é recuperável olhando; mostrar de menos não é.

- **Lista vazia dentro do ajuste não quer dizer "extrato não importado".** Foi o que a tela disse depois de importar 20 transações com sucesso: o extrato era do banco 461, conta 65260077, e o ajuste em execução declara outras três. O recorte estava certo; faltava a tela poder dizer isso. `GET /conciliacao/contas` responde de quais contas é o extrato — **sem** `ajusteId`, porque a pergunta nasce justamente quando o recorte escondeu tudo — e a frase passa a nomear a conta encontrada e apontar `Ajuste → Fontes de Recursos e Contas`. Mandar "importe o OFX" ali fazia repetir uma importação que já tinha dado certo.
- **Data de filtro não derruba o servidor.** `parseDataISO` lançava `Error` seco, e o tratador classifica isso como **500**: um `<input type="date">` com ano de cinco dígitos (`20267-06-01`, um toque a mais) respondia "Erro interno do servidor" numa tela em que o usuário só escolhia o período. Hoje lança `BusinessError` (422) com o valor na mensagem, e a tela nem envia o que sabe estar pela metade. A distinção não é cortesia: 5xx é o que vira alerta e o que faz o usuário achar que o sistema quebrou.
- **Dia que não existe deixou de virar outro dia.** `new Date('2026-02-30')` não é inválida para o JavaScript — rola para 2 de março. `parseDataISO` passou a conferir a volta, como `parseDataBR` já fazia. Coberto por `tests/datas.test.ts`, sem banco.


### O contexto não sobrevive ao upload

A importação de OFX respondia **500** com `tenantObrigatorio` recusando gravar `LancamentoExtrato` "sem órgão no contexto" — numa requisição cuja própria linha de log trazia o órgão. As duas coisas eram verdadeiras ao mesmo tempo porque leem de lugares diferentes: a linha de log lê `req.usuario`, a gravação lê o `AsyncLocalStorage`.

**O `AsyncLocalStorage` não atravessa o multer**, e a razão é do Node: o corpo multipart é lido do socket, e os eventos que entregam esses pedaços nascem no contexto da **conexão**, anterior a qualquer `run` nosso. Tudo que vem depois do upload continua fora do contexto.

- **O conserto fica no próprio `upload.ts`**, envolvendo cada middleware (`devolverAoContexto`), e não nas rotas: envolver rota a rota é confiar em que ninguém esqueça na próxima. Mesmo argumento das extensions de auditoria e de tenant.
- **Reentra com o contexto que `autenticar` guardou** em `req.contexto` — o mesmo objeto, não uma cópia remontada no upload, que poderia divergir dele.
- **Isso também devolveu o carimbo de autoria**: sem contexto, a extension de auditoria gravava anexo sem `criadoPor`, calada. Só o OFX gritava porque é o único upload que cria uma **raiz** — `Anexo` não tem `clienteId`, então nada o barrava.
- Erro do multer (tipo recusado, tamanho estourado) segue direto para o `errorHandler`, que não depende do contexto.

## Anexos — escolher o arquivo antes de o registro existir

`components/ui/Anexos.tsx`. O envio precisa do **id** do lançamento, que num cadastro novo só existe depois da gravação. Isso virava uma frase pedindo que a pessoa salvasse e voltasse — e na prática empurra o comprovante para "depois", que é justamente quando a fiscalização pergunta e ninguém acha o arquivo.

- **O formulário opta.** Passando `onPendentes`, o componente deixa escolher o arquivo antes, guarda a seleção **na memória da tela** e o formulário a envia com `enviarPendentes` assim que o registro nasce. Quem não passa continua vendo a frase: mudar o comportamento de quem não pediu faria o arquivo ser escolhido e **descartado em silêncio**, que é pior que não poder escolher. Hoje o **Pagamento** e a **Despesa** usam.
- **Nada de rascunho no banco.** Guardar o arquivo antes do dono exigiria um registro órfão a cada formulário abandonado. O preço é que fechar sem salvar descarta a escolha — e a tela diz isso, com borda tracejada e um aviso que conta quantos arquivos vão subir.
- **A conferência de tamanho e tipo passa a ser da tela.** No modo normal quem recusa é o servidor; aqui não há servidor no caminho, e sem isso o arquivo de 40 MB só seria recusado **depois** de o lançamento ter sido criado — o pior instante para descobrir. O limite espelha `TAMANHO_MAXIMO_ANEXO`.
- **Falha no envio não desfaz o lançamento**, e a tela não diz que desfez. `enviarPendentes` **devolve** as falhas em vez de lançar: o registro está gravado, e uma exceção faria a tela parecer que nada foi salvo. O formulário fica aberto já **apontando para o registro criado** (`idSalvo`), com os anexos no modo normal para tentar de novo.
- **`idSalvo` existe por causa de um caso estreito e caro:** sem ele, o segundo clique em Salvar depois de uma falha de upload criaria um pagamento **duplicado** — dois registros do mesmo dinheiro, que é o erro que ninguém percebe olhando. Pelo mesmo motivo o botão "Cancelar" vira **"Fechar"** e recarrega a grade: depois que o pagamento nasceu, cancelar já não cancela nada.
- Os envios são **em série**, não em paralelo: um lote de dez anexos simultâneos é exatamente a rajada que o teto de 300 req/min existe para conter.
- **O Contrato também é dono de anexo** (`Anexo.contratoFirmadoId`, papéis `CONTRATO` e `DOCUMENTO_AUXILIAR`), com o mesmo componente e a escolha antecipada no cadastro novo. A guarda do dono é o `buscar` do contrato — `ContratoFirmado` é raiz de tenant. Os arquivos aparecem também em **Visualizar** (só leitura): quem consulta é quem mais procura o contrato assinado. Coberto por `tests/anexoContrato.test.ts`, inclusive o órgão vizinho recebendo 404 pelo id.

### Cadastrar o credor e pagar, sem sair do lançamento

Dois atalhos pedidos pela operação, ambos **só de tela** — nenhuma rota nova, nenhuma coluna nova.

**O credor nasce num modal, com o formulário de verdade.** A nota chega com um fornecedor que ninguém cadastrou, e mandar a pessoa à outra tela custa o lançamento inteiro: ela volta e redigita número, data, valor e descrição. O modal reusa o **`FornecedorForm`**, não uma versão reduzida — meia validação criaria fornecedor pela metade, que a tela de Fornecedores cobraria depois.

- `FornecedorForm.onSuccess` passou a **devolver o que criou**. Recarregar a lista e procurar pelo nome acharia o homônimo errado; quem só fecha a tela ignora o argumento.
- O modal fica **fora do `<form>`** da despesa. Formulário dentro de formulário não é HTML válido, e o "Salvar" de dentro submeteria o de fora — a despesa seria gravada pela metade ao cadastrar o credor. (O portal do modal não resolve: evento de React borbulha pela árvore de componentes, não pela do DOM.)
- **O efeito que pré-seleciona o credor da nota passou a semear só o que está em branco.** Ele depende da lista de fornecedores, que agora cresce sem recarregar a tela: atribuindo direto, cadastrar um credor **desfazia a escolha** e devolvia o campo ao valor anterior, sem nada explicando.
- O `hint` do `Combobox` aceita **nó**, não só texto, pela mesma razão do vazio do `QuadroRelatorio`: dica que aponta o caminho vale mais que dica que descreve o campo, e caminho precisa de botão.

**O pagamento junto, e só onde ele cabe.** Boa parte da despesa chega com o comprovante.

- **Só na nota nova e só na não rateada.** Na rateada o valor não é o da nota, é a parcela de cada parceria — e quem a calcula é o quadro da tela de Pagamentos, com o teto por ajuste. Repetir metade dessa regra aqui produziria exatamente o erro que o rateio existe para impedir, com os totais fechando. A tela **diz** isso, em vez de esconder o campo sem explicação. Na edição o pagamento já existe (ou já foi decidido que não), e oferecer de novo convidaria à duplicidade.
- **Fonte e meio de pagamento saem da conta**, nunca da digitação — a mesma decisão do lançamento de Receita. E as contas oferecidas são só as **declaradas no ajuste em execução**: o recorte do portão vale aqui como vale lá.
- **Semeia o que já se sabe** ao marcar: hoje, e o líquido da nota. São os dois campos que o operador digitaria igual em nove de dez vezes. O teto continua sendo o **bruto**, porque é o que o servidor confere — há nota paga pelo cheio.
- **A conferência do pagamento roda antes de a nota ser criada.** Deixá-la para o servidor recusaria depois de a despesa já existir, e o usuário teria de ir a outra tela terminar o que começou aqui.
- **Falha no pagamento não desfaz a despesa**, e a tela não diz que desfez: a mensagem separa o que foi salvo do que não foi e aponta Execução → Pagamentos. O formulário fica apontando para o registro criado (`idSalvo`), que é o que impede o segundo clique em Salvar de criar uma **nota duplicada** — mesmo cuidado dos anexos, e pela mesma razão: duas notas do mesmo gasto ninguém percebe olhando.

### O comprovante não era alcançável da lista

O campo existia — no formulário, e só nele. Quem **confere** um pagamento não abre o formulário: o botão de editar exige faixa **Edição**, então o fiscal com Consulta não chegava ao arquivo que ele é o primeiro a procurar. E quem lança abria o formulário inteiro para anexar um PDF.

- **Clipe na grade**, ao lado de editar, abrindo só os anexos daquele pagamento. **Sem `exige`**: ver o comprovante é atividade de consulta.
- **`Anexos` ganhou `somenteLeitura`**, e é o par necessário do item acima: oferecer "anexar" a quem o servidor responde 403 seria prometer o que não se cumpre. Esconde anexar e remover; a lista e o abrir continuam.
- **O rateio descartava o arquivo em silêncio.** `ratearPagamento` fecha o formulário assim que a API responde, e a fila de pendentes morria ali — o usuário escolhia o PDF, clicava em Ratear e o arquivo sumia sem uma palavra. Agora ele sobe para **cada** pagamento criado: o rateio é um débito só no banco, mas vira um lançamento por parceria, e cada prestação enxerga apenas o seu — preso a um deles, os outros ficariam sem comprovante.
- Falha no envio depois do rateio **não desfaz os pagamentos**, e a mensagem diz quantos nasceram e manda anexar pelo clipe. Mesma decisão do `idSalvo`.

## Lançamento de Receita — a conta bancária traz a fonte

`Execução → Financeiro → Receitas`. O formulário perguntava a **fonte de recurso** e, num grupo separado, **banco, agência e conta**. Os quatro campos saíram e deram lugar a um só: **Conta bancária**, escolhida do cadastro.

- **O cadastro já sabia.** `ContaBancaria.fonteRecursoTipo` existe justamente para dizer de qual fonte aquela conta recebe. Perguntar de novo era pedir ao usuário que repetisse o que o sistema tinha — e abrir a chance de ele responder diferente: fonte "municipal" numa conta que o cadastro diz ser estadual, sem nada acusar.
- **Fecha um furo de rejeição que ninguém via.** `fonte_recurso_tipo` é **obrigatório** em `repasses_recebidos` no schema v1.14, e o `limpo()` do montador remove nulos: o repasse lançado sem fonte **sumia do JSON** e o documento voltava rejeitado. Por isso `REPASSE_RECEBIDO` passou a exigir a fonte — e só ele: nos outros tipos o bloco `receitas` transmite apenas descrição e valor, e exigir ali barraria lançamento válido por um dado que o Tribunal nunca vê. O caso já gravado continua aparecendo na conferência, porque o Ajv o reprova.
- **Quem deriva é o servidor**, não a tela. O payload manda só `contaBancariaId`; fonte, banco, agência e conta são copiados da conta no caso de uso. Aceitar os números do cliente permitiria gravar uma fonte que a conta desmente — a mesma decisão do percentual do rateio.
- **Os dados bancários continuam gravados, como fotografia.** Não são lidos pela relação: editar a conta amanhã não pode reescrever um lançamento já feito. (Seguem sendo controle interno — o bloco `receitas` não os transmite.)
- **Edição não apaga o que não mostra.** O formulário não exibe mais a fonte como campo, então editar a descrição de um lançamento antigo enviaria fonte nula. `resolverConta` **preserva** a fonte existente quando nenhuma conta é escolhida.
- **A conta inativada continua na lista** quando é a do registro. Sem isso, abrir um lançamento antigo mostraria o campo em branco e salvar desfaria o vínculo em silêncio.
- A fonte aparece **abaixo do seletor, como texto**: ela vai ao TCESP e quem lança precisa ver o que está sendo gravado. Campo que some sem deixar rastro faz a pessoa achar que o dado se perdeu.
- Sem nenhuma conta cadastrada o formulário avisa e aponta o caminho, em vez de deixar a pessoa descobrir no erro do servidor.

**Não há duas telas de receita.** `ReceitasTab` e `PagamentosTab` existiam no repositório com formulário próprio e outra fonte de contas, mas **nenhuma era importada**: o dossiê da prestação usa as telas de *seleção*, que apropriam o que a Execução lançou. Foram removidas — código morto que parece vivo é pior que ausente, porque convida a corrigir uma tela que ninguém abre.

## Cadastro do Rateio

`Cadastro → Financeiro → Rateio Administrativo – Custos Indiretos` — métodos de rateio para distribuir despesa entre ajustes, por período. É a **primeira tela de verdade fora dos placeholders** do módulo Financeiro.

- **O participante guarda uma base numérica só** (`RateioParticipante.base`), e o método diz o que ela significa: reais de receita, número de colaboradores, e amanhã área ou horas. O cálculo é sempre `base ÷ soma × 100` e não conhece nenhum dos dois. **Método novo custa uma entrada em `METODOS` e um valor no enum** — nenhuma migração, nenhum cálculo novo, nenhuma tela nova (o quadro é um componente só, e rótulo/formato/total vêm da definição do método).
- **O percentual não é gravado.** É recalculado das bases a cada leitura. Percentual gravado é foto de um cálculo: diverge da base assim que alguém edita, e ninguém percebe.
- **Método do maior resto, e não arredondamento.** Três ajustes iguais dão 33,333…%; arredondar cada parcela por conta própria soma 99,99% e o quadro não fecha — justamente a conferência que a tela existe para dispensar. Distribui-se o piso e a sobra vai de centésimo em centésimo a quem tem o maior resto: as parcelas exibidas somam **100,00% por construção**, e nenhuma se afasta mais de 0,01 da exata (que continua em `percentual`). Foi o `verificar:rateio` que reprovou a primeira versão.
- **Vigências podem se sobrepor, de propósito.** Um rateio pela receita e outro por colaboradores valem ao mesmo tempo — o método se escolhe pela natureza da despesa, não pela entidade. `vigentesEm` responde quais valem numa data, e nada é substituído automaticamente: o histórico é o que permite reproduzir uma prestação passada.
- **"Outros" não guarda participantes.** O critério ainda não foi definido; quadro que a tela não mostra viraria dado órfão. Em compensação, exige a descrição do critério, para o rateio ficar documentado.
- Validação **nos dois lados**: a tela avisa antes de enviar, o servidor recusa o que chegue por qualquer outro caminho. `npm run verificar:rateio` (33 checagens, sem banco) e o espelho da conta em `npm test` no frontend.
- Recurso `CADASTRO_RATEIO`. Excluir exige faixa **Total**; para tirar de uso sem perder histórico, o caminho é **inativar**.
- **Ligado ao documento fiscal** (§12): marcar "Proveniente de rateio" passa a escolher **um** método — a chave estrangeira garante que seja um só. Só aparecem os **vigentes na data de emissão**, que é onde o Período Adotado serve.
- **O percentual não é digitado nem enviado pela tela.** O servidor o recalcula do quadro, para o ajuste daquela prestação, e grava o resultado. Aceitar o número do cliente permitiria gravar 30% num ajuste que o rateio diz ser 10%, e nada acusaria. O valor gravado é **fotografia**: editar o rateio depois não mexe em nota já lançada — a prestação é registro histórico.
- **Ajuste fora do quadro é recusado**, não gravado com 0%: rateio que não inclui o ajuste não se aplica àquela despesa, e 0% subestimaria o gasto em silêncio.

### O recurso próprio da entidade — o quadro estava cobrando a fatia dela dos convênios

A entidade que recebe o repasse **também tem atividade própria**: o atendimento particular, o plano de saúde, o SUS. Essa atividade consome a mesma despesa administrativa que se está rateando — e ficava fora do quadro, porque `RateioParticipante.ajusteId` era obrigatório.

**Deixá-la de fora não a isentava: encolhia o denominador.** Um hospital com convênios de R$ 1,5 mi e R$ 500 mil e R$ 500 mil de receita própria era rateado **75/25** em vez de **60/20/20**. Numa nota administrativa de R$ 1.000, o convênio maior era debitado em R$ 750 quando lhe cabiam R$ 600 — e os R$ 150 de diferença entravam na prestação de contas como despesa da parceria. É achado clássico do Tribunal, e os totais fecham: ninguém descobre olhando.

- **A linha é "ou ajuste, ou origem própria", nunca as duas.** `ajusteId` virou opcional e ganhou o par `origem`, texto livre. **Várias por rateio**, porque a entidade costuma ter mais de uma fonte própria e somá-las numa só esconderia de onde veio a base.
- **A duplicidade da origem é conferida no caso de uso, não no banco.** O `@@unique([rateioId, ajusteId])` não a alcança: no Postgres, `NULL` nunca conflita com `NULL`. A comparação ignora acento e caixa, senão "Particular" e "particular" viram duas fatias da mesma coisa e cada uma sai pela metade.
- **Quadro só de recurso próprio é recusado.** Não há parceria a que debitar nada, e a nota lançada contra ele não produziria pagamento nenhum — o usuário descobriria só ao tentar lançar.
- **A parcela do recurso próprio não vira `Pagamento`**, e é a regra que torna o quadro honesto: aquela fatia a entidade paga com dinheiro dela, fora da prestação. Gerar o pagamento exigiria um ajuste a que debitar, e debitar a fatia da entidade a uma parceria é exatamente o erro que incluí-la veio corrigir. **Consequência que a tela diz:** a nota rateada deixa de ser integralmente paga aqui dentro — o que falta não é da parceria.
- `limiteDaParcela` continua recebendo um ajuste de verdade, e a busca nunca casa com a linha própria (nula). É o certo: não há teto a calcular para quem não paga por aqui.

**Um defeito latente corrigido junto.** `ratearValor` casava linha com participante por `find(x => x.ajusteId === l.ajusteId)`. Funcionava enquanto todo participante era um ajuste — com **duas** origens próprias (ambas nulas) as duas casariam com a primeira, e a segunda receberia a base da outra. Passou a casar **por posição**, que é o que `calcularRateio` sempre garantiu ao montar as linhas na ordem dos participantes. O mesmo valia no `percentualDe` do quadro, na tela, onde o sintoma seria o mesmo percentual repetido somando mais de 100%.

`LinhaQuadro` ganhou `id` próprio pela mesma razão: o `ajusteId` servia de `key` do React e duas origens próprias colidiriam — apagar "Particular" faria sumir "Plano de saúde".

Coberto por `npm run verificar:rateio`, com os números do caso real (75/25 → 60/20/20, e a nota de R$ 1.000 passando de R$ 750 para R$ 600 no convênio maior).

### O teto do pagamento numa nota rateada

**O saldo da nota não serve de teto quando ela é rateada** — e essa era a brecha. Uma nota de R$ 500,00 dividida 75/25, com a parcela de 75% já paga, mostra *"resta R$ 125,00"*: dinheiro do **outro** ajuste. Pagá-lo dentro do ajuste de 75% fechava a nota certinho, passava por toda validação, e a prestação saía com uma despesa que não é daquela parceria. Ninguém descobre olhando — os totais batem.

- **A nota rateada exige que o pagamento diga de qual ajuste é.** Sem isso não há parcela contra a qual comparar, e o lançamento poderia depois ser apropriado por qualquer prestação (`Pagamento.ajusteId` nascia nulo no lançamento manual). O campo só aparece na nota rateada: nas demais o ajuste continua vindo da apropriação, e perguntar ali seria etapa a mais sem nada em troca.
- **O teto é a parcela do ajuste menos o que aquele ajuste já pagou naquela nota** (`somaPagaDaNotaPorAjuste`), não a soma geral. O teto da nota inteira continua valendo por cima — os dois se somam, não se substituem.
- **`limiteDaParcela` é pura e fica no core**, coberta por `verificar:rateio` sem banco: o número decide dinheiro na prestação de contas. Ela reusa `ratearValor`, o mesmo do lançamento rateado — duas contas para o mesmo valor divergiriam no centavo do maior resto, e a diferença apareceria como recusa inexplicável de um pagamento de R$ 0,01.
- **Ajuste fora do quadro é recusado**, não tratado como parcela zero: a nota não lhe diz respeito.
- **`useRateioDaNota` é hook porque duas partes da tela precisam do mesmo número** — o painel, que mostra a divisão, e o formulário, que limita o valor. Cada um calculando por si traria de volta a divergência de centavo.
- **A lista de "Documento / vínculo" oferece só o que falta pagar.** Nota quitada não é opção: escolhê-la leva a um formulário que não aceita valor nenhum, e a lista enche de linhas que existem para serem descartadas. Escondendo-as, o combo passa a responder também *"o que ainda devo?"*. O que falta entra no subtítulo de cada linha, e a nota do lançamento **em edição** permanece mesmo quitada — sem ela o campo abriria em branco e salvar apagaria o vínculo. Quando alguma some, o rótulo diz quantas: nota que "sumiu" não pode virar suspeita de dado perdido.
- **O ajuste do pagamento deixou de ser campo.** O portão da Execução já escolheu a parceria; perguntar de novo era a mesma escolha duas vezes, com a chance de as duas discordarem — e, enquanto o campo ficava vazio, o teto do valor caía no saldo da nota inteira. Hoje a tela **mostra** qual ajuste é, quanto é a parcela dele e quanto ele já pagou nesta nota. Fora do quadro não há parcela, e aí o aviso diz o que é verdade: a despesa não é desta parceria.
- **O "já pago" é lido da nota, não da grade.** A grade desta tela é recortada pelo ajuste em execução — é o portão funcionando —, mas a nota rateada é paga por **vários** ajustes: somar só o que a grade mostra dava um saldo maior que o real. A tela prometia "Até R$ 375,00" numa nota de R$ 500,00 que já tinha R$ 375,00 pago pela outra parceria, e quem descobria era o servidor, no clique de Salvar. `GET /pagamentos` passou a aceitar `documentoFiscalId`, **sem** recorte de ajuste, e é dele que saem os dois números.
- **Os dois tetos valem, e o menor manda** — como no servidor. A parcela limita o que é desta parceria; o saldo da nota limita o que a nota ainda comporta. Aplicar só a parcela fazia a tela prometer um valor que o servidor recusava pelo outro lado, com duas frases contraditórias na mesma janela.
- **Na lista de notas, a rateada não anuncia "resta".** O que sobra para este ajuste é a parcela dele menos o que ele pagou, e a lista enxerga só os pagamentos da parceria em execução: um "resta" calculado sobre a nota inteira seria dinheiro de outra parceria anunciado como disponível. Ela se identifica como "rateada entre ajustes", e o número certo aparece ao escolhê-la.
- No quadro, a linha do ajuste que está sendo lançado fica **em destaque** e as outras esmaecidas. Não é enfeite: o painel mostra a nota inteira, mas só uma daquelas parcelas pode ser paga ali, e sem a marca o usuário lê "resta R$ 125,00" e supõe que pode pagá-los.

### A divisão aparece no lançamento da despesa, não só no pagamento

O quadro da divisão existia só na tela de Pagamentos — e quem lança a nota decide ali, no formulário da Despesa, qual método de rateio usar. Escolhia às cegas: o efeito da escolha (quanto vai para cada parceria) só aparecia dias depois, para outra pessoa, na hora de pagar.

Agora a mesma tabela aparece assim que o método é escolhido, e se refaz a cada tecla do valor.

- **A conta saiu de dentro da tela de Pagamentos** para `types/rateio.ts` (`ratearValor`, espelho do core), e a tabela virou `components/rateio/QuadroDivisao.tsx`. Duas prévias da mesma divisão divergiriam no que não se vê — o centavo do maior resto, a linha de recurso próprio, a casa do percentual —, e o usuário leria dois quadros diferentes da mesma nota. É o mesmo argumento que já fez `useRateioDaNota` ser um hook.
- **Divide o líquido, não o bruto.** É o que o painel do Pagamento divide; ratear o bruto aqui mostraria um número que a tela seguinte não repetiria.
- **Sem valor digitado, o quadro aparece zerado em vez de sumir.** Os percentuais já respondem "como esta nota vai se dividir", que é metade da pergunta, e um painel que só nasce depois do valor faria a escolha do método continuar às cegas.
- **O ajuste em execução não entra como "lançando", e sim como "em execução".** A nota rateada é de todas as parcerias do quadro — ela não está sendo lançada para uma. A etiqueta é um parâmetro da tabela justamente para a mesma marca não afirmar coisas diferentes nas duas telas.
- **Ajuste em execução fora do quadro vira aviso**, não bloqueio: a nota pode mesmo ser de outras parcerias. Mas quem a lança dentro de um ajuste que o rateio não inclui está prestes a não ver aquela despesa em prestação nenhuma — e é a apropriação, meses depois, que recusaria.
- `ratearValor` do front é travado por `types/rateio.test.ts` com os números do caso real (75/25 → 60/20/20) e o das três parcelas iguais que somam R$ 100,00, não R$ 99,99.

## Fiscalização | Monitoramento (Workflow)

`/fiscalizacao` — as providências e seus prazos. É a outra metade do sino: ele **calcula** prazos a partir dos dados, esta tela **registra o que foi feito** a respeito. Sem ela o sistema sabe cobrar e não sabe que já foi atendido, e um aviso que continua piscando depois de resolvido ensina o usuário a ignorá-lo.

Grade + formulário no padrão dos cadastros, com quatro recortes (Em aberto / Atrasadas / Minhas / Todas), KPIs no topo e **concluir a um clique** na grade — é o caminho comum do módulo, não algo escondido dentro do formulário.

- **Uma tarefa concluída só silencia o alerta que o sistema não consegue conferir sozinho.** É a regra central (`ALERTAS_SILENCIAVEIS`, em `core/tarefa/Tarefa.ts`): cadastro de Ajuste, cadastro de Aditivo e Declaração Negativa são atos praticados **na tela do TCESP**, fora daqui — a tarefa concluída é a única prova possível, e continuar cobrando seria ignorar o registro do usuário. Já **certidão, prestação rejeitada e prestação do exercício ficam de fora**: são fatos dos nossos próprios dados, e concluir tarefa não renova certidão nem muda o status no Tribunal. Nesses, a tarefa aparece ligada ao alerta e o alerta **permanece** — silenciá-los faria o sistema desmentir o que ele mesmo sabe.
- **`Tarefa.origemAlerta` guarda a chave do alerta** (`cadastro-ajuste:<id>`, `certidao:<id>`…), não um id de tabela: alerta não é gravado. É esse campo que liga as duas pontas, e por isso é **imutável na edição** — trocá-lo desligaria a tarefa do prazo que ela existe para atender.
- **Tarefa nascida de alerta é idempotente.** O botão "Gerar tarefa" fica a um clique e o sino é consultado por várias telas; sem isso, dois cliques viram duas tarefas para o mesmo prazo. Repetir a origem devolve a que já existe — exceto se ela foi **cancelada**, caso em que a providência foi descartada e o alerta volta a cobrar.
- **A criação acontece na tela, não com um POST do sino.** O botão leva a `/fiscalizacao` com o formulário já preenchido (título, prazo, ajuste e a chave de origem): o usuário ainda escolhe responsável e confere o prazo, e uma tarefa criada em silêncio apareceria depois sem dono nem contexto.
- `concluidaEm` é decidido pelo servidor a partir do status, nunca vem do payload: carimba na virada e **preserva o carimbo** enquanto continuar concluída, para uma edição de texto não reescrever a data do feito.
- **`Projeto` continua no schema e sem uso.** A tarefa liga direto ao `Ajuste`, que é o recorte do dia a dia; inventar projeto invisível só para satisfazer uma FK criaria linha que ninguém administra. `Tarefa.projetoId` virou opcional para isso.
- **`npm run verificar:workflow`** (sem banco) cobre validação, o carimbo da conclusão, a idempotência, a imutabilidade da origem e a própria lista de silenciáveis — acrescentar `CERTIDAO` a ela é o erro mais caro do módulo. O comportamento do silêncio é provado em `verificar:alertas`.
- Recurso `FISCALIZACAO`. Excluir exige faixa **Total**; para encerrar sem apagar histórico, o caminho é o status **Cancelada**.

## Isolamento multi-tenant

Cada órgão só enxerga os próprios dados. O filtro vive numa **extension do Prisma** (`extensaoTenant.ts`), como a auditoria, e pelo mesmo motivo: vale para todo caminho que consulte, inclusive código futuro. Repositório novo sem a cláusula funcionaria perfeitamente para quem o escreveu — e para os outros órgãos também.

- **Só as raízes são filtradas.** `MODELS_COM_CLIENTE` sai do schema (os models com `clienteId`, incluindo a trilha de auditoria) mais o `Cliente`, recortado pelo próprio `id`. Os demais alcançam o órgão pelo pai — bloco da prestação → prestação → ajuste —, então filtrar a raiz fecha o caminho. Denormalizar `clienteId` nas 44 tabelas responderia com uma coluna o que a relação já responde.
- **Alguns filhos são filtrados por relação** (`POR_RELACAO`), porque há consultas que os alcançam **sem passar pelo pai** — e para esses "o pai já foi filtrado" é falso. São: `PrestacaoContas` (via `ajuste`), `TermoAditivo`, `DocumentoRegularidade`, `MembroDiretoria`, `MembroConselho`, `AtaDiretoriaArquivo` (via `entidade`) e `RelacaoEmpregado`, `ServidorCedido`, `EmpenhoPrestacao`, `DocumentoFiscal` (dois saltos, via `prestacao.ajuste`).

  Recortar **`PrestacaoContas`** fecha a subárvore inteira de ~28 blocos de uma vez, sem tocar em nenhum deles: todo caso de uso de bloco começa por `garantirPrestacao(id)`, então uma prestação de outro órgão simplesmente "não existe". Os demais entraram porque o sino (`PrismaAlertaRepository`) e o relatório do titular da LGPD (`PrismaTitularRepository`) os varrem direto — este último **por CPF**, o que sem recorte encontraria a mesma pessoa nos dados de todos os clientes.

- **Limite que resta:** filho alcançado pelo id do pai, fora dessa lista, continua confiando em que o pai foi validado antes. São UUID v4, que não se adivinha, mas isso não é isolamento — rota nova que consulte um filho por id precisa conferir o dono pela raiz, ou entrar em `POR_RELACAO`.
- Operação de chave única (`findUnique`, `update`, `delete`, `upsert`) recebe o filtro **ao lado** da chave (o Prisma exige uma no topo); as demais recebem por **`AND`**, para um filtro do chamador com a mesma chave não sobrescrever o do tenant.
- **Contexto sem órgão = sem filtro, mas não sem dono.** Ler sem recorte continua legítimo: é o caso de seeds, scripts e startup, que precisam enxergar tudo. **Gravar** sem órgão deixou de ser — `clienteId` é obrigatório nas raízes, e quem cobra é `tenantObrigatorio()` (`shared/contexto.ts`). O token leva o órgão no claim `cli`, lido no login; trocar um usuário de órgão só vale no próximo login.
- **`create` é carimbado *e* exigido.** A extension de auditoria preenche `clienteId` junto do `criadoPor` — vale para todo caminho que grave, inclusive código futuro. Desde o aperto, o repositório também o informa explicitamente: é o que faz o **compilador** cobrar, e raiz nova que esqueça o dono não compila. O carimbo passou a valer também no **`createMany`**, onde faltava: a importação de extrato OFX gravava as linhas sem órgão e elas nasciam invisíveis para todos, sem erro nenhum a investigar.
- **O órgão nunca vem do payload.** `CriarAjusteDTO.clienteId` chegava do corpo da requisição e era gravado: dava para criar um ajuste dentro de outro órgão, e para **mover** o próprio ajuste para fora do seu, vendo-o sumir. Nenhum dos dois era alcançável pela tela — que só lista o órgão de quem está logado —, mas a rota aceitava. Hoje `toData` não emite o campo e a criação lê do token.
- **`npm run verificar:tenant`** exercita a regra como função pura, sem banco, e cobra as duas invariantes do aperto: toda raiz com `clienteId` obrigatório (exceto `RegistroAuditoria`, ver abaixo) e nenhuma chave de cadastro com `@unique` global ao lado do composto.

**Ordem obrigatória do backfill (fase 4).** `Usuario.clienteId` só pode ser preenchido **junto** com o das demais raízes, nunca antes. Motivo: `permissoesCache` resolve o grupo por nome e passa pelo filtro; grupo não encontrado vira "nenhuma permissão configurada", que **libera tudo**. Um usuário com órgão cujo grupo ainda esteja sem órgão ganharia acesso total — não ficaria trancado.

### A migração, em ordem

As chaves de duplicidade dos cadastros ganharam o par `@@unique([clienteId, …])`, e durante a migração conviveram com o `@unique` global — o composto não travava nada enquanto `clienteId` era nulo (no Postgres, `NULL` nunca conflita com `NULL`), então era o global que segurava a duplicidade. Trocar os dois de uma vez abriria uma janela sem trava nenhuma.

Ordem em produção — **os quatro passos já rodaram**:

1. **`db:push`** — cria as colunas e os índices compostos. Nada muda de comportamento.
2. **`npm run tenant:backfill`** — atribui um órgão a todos os registros sem dono, **numa transação só**. Com mais de um órgão cadastrado ele para e pede o id, em vez de adivinhar: adivinhar aqui é entregar os dados de um cliente a outro.
3. **Todos relogam** — o token só leva o órgão a partir do próximo login.
4. **O aperto** — os `@unique` globais saíram e `clienteId` virou obrigatório. O passo que consuma a migração, e que só era seguro depois do backfill.

**O que o aperto conserta, e que não era visível antes:** com a trava global, o segundo órgão não conseguia cadastrar um fornecedor que o primeiro já tivesse — recebia erro de duplicidade sobre um registro que nem enxerga. Valia para `Fornecedor.documento`, `Colaborador.cpf`, `BemCedido.identificador`, `ServidorCedidoCadastro.cpf`, `EntidadeBeneficiaria.cnpj`, `Empresa.cnpj`, `Ajuste.codigoAjuste`, `Usuario.documento` e o composto global `ContratoFirmado[numero, credorDocumento]` — este último o menos óbvio: o contrato "001/2025" com o mesmo fornecedor existe legitimamente em duas prefeituras.

**O e-mail do usuário continua único no sistema inteiro**, e é a exceção certa: é por ele que se entra, antes de haver órgão. O CPF passou a ser único **por órgão** — a mesma contadora atende duas prefeituras e precisa de um usuário em cada.

**`RegistroAuditoria.clienteId` é a única raiz que continua opcional**, e de propósito: `registrar()` grava fora do contexto de requisição, e script ou seed não tem órgão a carimbar. Um nulo ali já é uma linha que ninguém enxerga (o filtro compara `clienteId = X`); exigir a coluna a transformaria em linha **perdida**, já que falha ao auditar não derruba a operação de negócio. Dos dois modos de errar, o silencioso é o pior.

Uma consequência de leitura: quem buscava por chave de cadastro (`buscarPorDocumento`, `buscarPorCpf`, `buscarPorCodigo`…) passou de `findUnique` para **`findFirst`** — a chave não é mais única no sistema, e o recorte por órgão entra pela extension, por `AND`.

### Suporte — a equipe do fornecedor

O carimbo automático resolve o dia a dia (o admin da Prefeitura X só cria usuários da Prefeitura X) mas não o começo: o **primeiro** usuário de um cliente novo nasceria no órgão de quem o criou. Daí a marca `Usuario.suporte`.

- **A fronteira é um campo booleano do usuário, nunca um nome de grupo.** Grupo é cadastro livre — bastaria criar um chamado "Suporte" para furar o isolamento inteiro. A marca nasce desligada e só se concede por comando: `npm run suporte:conceder -- <email>` (`suporte:revogar`, `suporte:listar`). Vai no token como claim `sup`.
- **Suporte não é passe-livre.** Ele continua operando **dentro de um órgão de cada vez** — o que ganha é poder escolher qual, em `POST /suporte/atender`, que reemite o token com outro `cli`. O órgão atendido fica sempre à vista, na barra superior (`SeletorOrgao`, em âmbar): quem atende vários clientes precisa saber em qual está *antes* de digitar, porque lançamento no órgão errado é indistinguível de lançamento certo até alguém conferir. A troca recarrega a página — telas já carregadas mostrariam dados de um cliente sob o rótulo de outro.
- **Provisionar** (`/suporte/provisionar`) cria órgão + grupo `Administrador` + primeiro usuário **numa transação**. Meio provisionamento é pior que nenhum: órgão sem administrador não é acessável, e usuário sem grupo cai na regra de "grupo nunca configurado", que libera tudo. O endereço do admin fica em branco de propósito — o suporte não tem por que saber onde ele mora.
- As rotas `/suporte/*` ficam **fora do `exigirPermissao`**: a matriz é por órgão, e elas existem justamente antes de haver um. Quem não tem a marca recebe **404**, não 403 — 403 confirmaria que existe uma administração global.
- **`prismaGlobal`** (em `prisma.ts`) é o único client sem o recorte por órgão, e existe só para isso. `verificar:tenant` reprova qualquer import dele fora de `PrismaSuporteRepository` — é um furo que nenhum teste de funcionalidade pegaria, porque tudo continua funcionando.

**`GrupoUsuario.nome` é a exceção entre as chaves: o `@unique` global já saiu.** As outras sete identificam a mesma pessoa ou o mesmo ajuste em qualquer lugar, então a trava global ainda protege enquanto `clienteId` é nulo. Nome de grupo, não: dois órgãos têm legitimamente um `Administrador`, a trava não protegia nada e impedia provisionar o segundo cliente — foi a CI que mostrou, ao reprovar o teste de isolamento.

**Banco vazio não se alcança sozinho.** Sem usuário não há login, sem login não há token, e sem token não há como chamar `/suporte/provisionar`. `npm run bootstrap` é o único caminho que cria usuário sem ninguém autenticado: primeiro órgão + grupo + primeiro usuário **com a marca de suporte**, para que daí em diante tudo aconteça pela interface. Recusa rodar se já existir usuário.

## Permissões por grupo (RBAC)

O que cada grupo pode fazer em cada tela. `GrupoUsuario` → matriz de recursos × faixa; o banco guarda ações (`Permissao.modulo` + `acao`), a faixa é conceito de interface.

| Faixa | Ações gravadas |
|---|---|
| Sem acesso | — |
| Consulta | `READ` |
| Edição | `READ`, `CREATE`, `UPDATE` |
| Total | + `DELETE` |

`APPROVE` fica fora da escala: transmitir a prestação ao TCESP não é "editar mais forte", é assinar — alguém pode ter acesso total ao conteúdo e não poder transmitir.

- **Grupo sem permissão configurada = acesso a tudo.** Enquanto um grupo nunca tiver passado
  pela matriz, ele acessa tudo — o sistema funciona como antes de existir controle, sem seed
  nem configuração prévia. A verificação é **por grupo**: configurar um grupo não pode trancar
  os demais (a primeira versão desta regra era global e trancou todo mundo na primeira gravação).
- **Uma marca separa `nunca configurado` de `configurado para não acessar nada`.** Salvar a
  matriz grava sempre uma permissão no módulo reservado `__CONFIGURADO__`. Sem ela, restringir
  um grupo até o fim o liberaria por completo — o oposto exato da intenção de quem salvou.
- **Recurso não declarado = bloqueado.** O gate (`exigirPermissao`) roda por família de rotas e tira a ação do método HTTP (GET→READ, DELETE→DELETE, resto grava). Rota nova sem recurso não responde a ninguém, em vez de responder a todos.
- **`npm run verificar:permissoes`** reprova rota sem gate e recurso sem rota. É a verificação mais importante do conjunto: a falha aqui é silenciosa — rota sem `exigirPermissao` funciona perfeitamente para quem a criou, e para todo mundo mais também. Quem precisa ficar de fora se declara em `LIBERADAS`, **com o motivo**.
- O mesmo script confere **o menu do frontend**: tela em `navigation.ts` sem `recurso` não aparece na matriz, e o administrador configura tudo que vê concluindo que cobriu o sistema. Exceções se justificam em `MENU_SEM_RECURSO` — hoje só o Dashboard (porta de entrada; cada painel dentro dela confere a própria permissão). As telas de Execução que ganharam backend (Despesas, Receitas, Pagamentos, Guias, Conciliação, e agora o **Técnico**) já declaram recurso; o Rateio e as **Contas Bancárias** saíram de lá para `Cadastro → Financeiro` — conta é cadastro do órgão, não lançamento. O recurso das contas continua se chamando `EXECUCAO_CONTAS`: renomeá-lo apagaria as concessões já gravadas e todo grupo configurado perderia o acesso em silêncio.
- **Duas conferências sobre a própria conferência**, ambas nascidas de buracos reais:
  - **Exceção que sobrevive à tela é reprovada.** A entrada de `/execucao/financeiro/rateio` ficou na lista depois que a tela mudou de lugar. Ruído hoje, armadilha amanhã: o dia em que alguém criar uma rota naquele caminho, ela nasce fora da matriz com uma justificativa plausível já escrita.
  - **O leitor de `navigation.ts` confere a própria cobertura.** Ele casava `{ label: '…' … to: '…' }` numa tacada, o que exigia `{ label:` na mesma linha — item quebrado em várias linhas (o que o formatador faz com rótulo longo) **não existia para o script**, e a checagem dizia "tudo ok" sobre uma tela que nunca viu. Agora a busca é ancorada em `to:` e o total lido é comparado com o total de rotas do arquivo.
- **As permissões não entram no JWT.** Ficam no banco, com cache de 30s por grupo (`permissoesCache.ts`). No token, mudar uma permissão só valeria no próximo login — quem configurasse alteraria, testaria e concluiria que não funciona.
- **Trava contra auto-bloqueio:** ninguém pode salvar uma matriz que remova o acesso do **próprio grupo** a `CONFIG_GRUPOS` — a matriz é o único lugar de onde se reconfigura permissão, então seria irreversível pela interface. Vale para qualquer nome de grupo; a primeira versão olhava só para Administrador e Suporte e deixou de fora exatamente o caso que aconteceu.
- **`npm run permissoes:liberar`** apaga todas as concessões e devolve todos os grupos ao estado de nunca configurado (acesso a tudo). É a saída de emergência de quem se trancou: um comando explícito, e não uma exceção no código que enfraqueceria o controle todo dia.
- **Sem acesso não vê mensagem, vê o Dashboard.** O item já não aparece no menu; quem chega pela URL é redirecionado sem aviso (`RequerPermissao`). Uma tela de "acesso restrito" informaria a existência do que não deveria ser procurado.
- `npm run permissoes:seed` concede tudo à administração e consulta aos demais — só para grupos que ainda não têm nenhuma permissão, então rodar de novo não desfaz configuração feita à mão.
- A tela fica em **Configurações → Grupos de Usuários**, no ícone de escudo da grade.

## Espelho da Prestação de Contas

`/prestacao-contas/:id/espelho` — o documento inteiro numa página, para conferência antes de transmitir e para arquivo impresso. Botão **Espelho** no rodapé do dossiê da prestação.

Renderiza o **mesmo `documentoJSON`** que vai ao TCESP (`GET /prestacoes/:id/json`), não uma consulta própria. Se montasse os números por conta própria, poderia mostrar um total e o Tribunal receber outro — e a conferência esconderia justamente o erro que deveria revelar.

- **Bloco novo no montador aparece sozinho.** A renderização é genérica (lista vira tabela, objeto vira lista de campos) e `BLOCO_LABEL` só traduz o nome; sem rótulo, o bloco aparece com o nome humanizado em vez de sumir.
- **Erros e avisos no topo**, antes dos 29 blocos: quem abre o espelho para transmitir precisa saber o que barra o envio antes de ler o documento.
- Impressão pelo navegador (`@media print` em `index.css`): menu e barra somem, cabeçalho de tabela repete entre páginas, e `break-inside-avoid` evita bloco partido ao meio.
- Basta faixa **Consulta** em `PRESTACAO_CONTAS` — revisar não deveria exigir permissão de editar.

## "Esta prestação está pronta?" — o painel de pendências

No topo do dossiê da prestação, acima dos blocos. `GET /prestacoes/:id/conferencia`.

O Espelho já mostrava erros e avisos — mas só para quem o abre, e **quem abre o Espelho já decidiu transmitir**. O erro caro não é o de quem confere; é o de quem não sabia que havia o que conferir. Daí a resposta vir para onde se preenche.

**A distinção que justifica o módulo:** `erros` é o que o **Tribunal rejeita**; **pendência** é o que **passa na validação e mesmo assim está errado**. O JSON Schema aceita `documentos_fiscais: []` — uma prestação sem nenhuma nota, sem nenhum pagamento e sem nenhum empenho é estruturalmente válida, é transmitida, é aceita, e volta como inconformidade meses depois. Essa lacuna não era coberta por nada, e é o que `conferirPrestacao` preenche. Os dois vêm separados na resposta e na tela: misturá-los faria o usuário tratar prestação vazia como erro de formato.

- **Vazio legítimo não é pendência.** Desconto, devolução, glosa, bem cedido, empregado e servidor cedido costumam ser zero numa parceria que correu bem. Apontá-los ensinaria a ignorar o painel — que é a única coisa que um painel de pendências não pode fazer. Acrescentá-los à lista é o erro mais caro deste módulo, e `verificar:conferencia` reprova explicitamente cada um.
- **O que depende de contexto só é cobrado quando o contexto confirma.** Empenho só de quem empenha (`Cliente.empenhaRepasse`); relatório de atividades só se o ajuste **tem** metas; categoria fora do plano só se há plano. Sem isso, a pendência viraria ruído para uma parte dos clientes. Esse contexto vem de `IMontadorRepository.contextoConferencia` — consulta própria, e não campos novos em `DadosMontagem`, que é o que vira documento JSON e não pode ser engordado com dado que não se transmite.
- **A regra do plano é reconferida aqui.** `conferirNoPlano` já barra ao apropriar a nota, mas a barreira é daquele instante: o plano muda depois, e nota apropriada antes da regra nunca passou por ela.
- **Monta o documento e o descarta.** Mesmo custo da prévia do JSON, e é o preço de a conferência enxergar exatamente o que seria transmitido, em vez de uma segunda opinião que pode divergir. Por isso **carrega sob demanda**, no botão — não ao abrir o dossiê.
- **Cada pendência leva à aba onde se resolve.** Painel que aponta problema sem dizer onde arrumá-lo devolve ao usuário a busca que ele veio evitar. Pendência do ajuste (não da prestação) não vira botão: não há aba para onde levar.
- `pronta` exige as duas coisas — nenhum erro **e** nenhuma pendência `IMPEDE`. Atenção e aviso não travam: são para ler.
- **`npm run verificar:conferencia`** (46 checagens, sem banco) cobre o critério, não a aritmética. Errar aqui é silencioso nos dois sentidos: uma pendência a mais e o painel vira ruído; uma a menos e ele afirma que está tudo certo numa prestação oca.

## Períodos de prestação ao concedente (mês a mês)

`Prestação de Contas → Períodos (concedente)`. Ao lado da prestação **anual** do Audesp existe a que a entidade entrega à prefeitura **período a período** — em geral o mês: 14/12/2026 a 31/12/2026, depois 01/01/2027 a 31/01/2027… De cada período saem o **RP (Demonstrativo Integral)** e a relação das despesas **contabilizadas, pagas e a pagar**. Pedido de Catanduva (12/2026).

- **`PeriodoPrestacao` é raiz de tenant** (ajuste, início, fim, situação ABERTO/FECHADO). Regras puras em `core/periodoPrestacao/periodo.ts`: **sobreposição é recusada** (um dia em dois períodos poria a mesma despesa em dois RPs); buraco entre períodos não (o primeiro começa no meio do mês). A sugestão é o dia seguinte ao último até o fim daquele mês; o primeiro começa na vigência.
- **Fechar trava os lançamentos com data dentro do período** — despesa (`dataEmissao`), pagamento (`dataPagamento`), receita (`dataRepasse`) e transferência (`data`): não se criam, não se alteram, não se excluem (409 `PERIODO_FECHADO`). É o que mantém o RP entregue igual ao sistema. A nota rateada é conferida contra os períodos de **todos** os ajustes do quadro.
  - **A trava é uma extension do Prisma** (`extensaoPeriodoFechado.ts`), pelo argumento de sempre: despesa e pagamento são gravados pelo formulário, pelo rateio, pela despesa com pagamento junto e pelo atalho da conciliação.
  - **A lista é de campos _liberados_** (`CAMPOS_LIVRES` em `core/periodoPrestacao/trava.ts`): apropriação na prestação anual (`prestacaoId` — a anual soma o exercício inteiro, inclusive os meses já prestados), conciliação (o extrato de dezembro chega depois do fechamento de dezembro), arquivo da nota e o nome do credor propagado. Campo novo nasce **travado**. Com o registro anterior à mão, só conta o que muda de valor — apropriar regrava o mesmo `ajusteId`.
  - **A nota de dezembro paga em janeiro** continua pagável: o que decide é a data do *pagamento*.
  - Fechado não se edita nem se exclui; o caminho é **reabrir**, que passa pela trilha de auditoria.
- **O RP do período é o mesmo Demonstrativo do anual**, com outra régua (`DadosDemonstrativo.periodo`): "neste período" no lugar de "neste exercício". Três fontes mudam, porque no meio do ano a prestação anual não fecha: **repasses** saem do Financeiro (`Receita` REPASSE_RECEBIDO), **devoluções** de qualquer prestação do ajuste, e o **saldo (A)** é calculado dos lançamentos anteriores ao início (entradas − pagamentos − devoluções), substituível na tela como no anual.
- As rotas ficam em `/periodos-prestacao` sob `PRESTACAO_CONTAS` — inclusive as **despesas** do período, que reusam `RelatorioUseCases.despesas`: exigir também `RELATORIOS` para imprimir o próprio RP trancaria o caminho principal.
- Coberto por `tests/periodoPrestacao.test.ts` (sem banco) e `tests/periodoFechado.test.ts` (a corrente inteira, com Postgres: criar, sobrepor, RP, fechar, travar, pagar em janeiro, reabrir).

### Competências do plano fixadas pelo concedente

Catanduva celebra em 12/12/2026 e fixa cronograma e execução de **jan a dez/2027**. A regra da vigência (`mesesEfetivos`) daria dez/2026 a nov/2027. `Ajuste.competenciaInicial`/`competenciaFinal` (`AAAA-MM`, as duas ou nenhuma) substituem a vigência **só para o plano e o cronograma** — a vigência continua a do termo, que é a que vai ao Audesp.

- `vigenciaDoPlano` (core, espelhada em `types/planoAplicacao.ts`) devolve datas que cobrem os meses inteiros, então `janelaDoExercicio` e o cronograma não precisam saber da substituição.
- **A despesa anterior à primeira competência conta no primeiro ano do plano** (decisão do usuário): `exerciciosDaExecucao` faz o "Execução × Plano" de 2027 somar as prestações de 2026 e 2027.

## Relatórios

`/relatorios` — acompanhamento gerencial. **Para dentro do órgão**, não para o Tribunal (isso é o Espelho) nem para o portal (isso é a Transparência). Três recortes, com filtro por ajuste e exercício, export CSV e impressão:

| Relatório | Responde |
|---|---|
| **Execução por ajuste** | do pactuado, quanto saiu do órgão e quanto a OSC já gastou |
| **Repasses: previsto × realizado** | atraso em dias e diferença de valor em cada parcela |
| **Prestações por situação** | panorama por exercício + **os ajustes que nunca prestaram contas** |

- **"Em poder da OSC" (repassado − pago) é o número que ninguém tinha à mão.** Não é irregular por si, mas é o que mostra dinheiro parado na conta da entidade. Negativo aparece em vermelho: pagou mais do que recebeu.
- **O atraso de repasse é achado clássico do TCESP**, e o dado sempre esteve ali — `RepassePrestacao` guarda `dataPrevista` e `dataRepasse` no mesmo registro. Faltava subtrair uma da outra. Linha com ≥ 5 dias ganha destaque.
- **O relatório de execução parte dos ajustes, não das prestações**, para que ajuste sem prestação nenhuma apareça com execução zerada — que é justamente o que se quer enxergar. Some-se a lista explícita em "por situação".
- **Cuidado de tenant, o primeiro que sai do papel:** `RepassePrestacao` e `Pagamento` **não** são raízes e a extension não os filtra. Toda consulta em `PrismaRelatorioRepository` parte das **prestações** (que descem de `Ajuste`, filtrado) e só então restringe os blocos aos ids obtidos. Agregar direto sobre os blocos somaria os valores de todos os órgãos — e daria um relatório errado sem erro nenhum.
- `QuadroRelatorio` é o molde: cada coluna diz como se desenha (`celula`), como se exporta (`texto`) e o que soma no rodapé (`rodape`). Relatório novo custa uma lista de colunas, não uma tela.
- Recurso `RELATORIOS`, faixa Consulta basta.

### Despesas do período — os três quadros do fechamento

Aba **Despesas do período**, a primeira do módulo. Vem do documento que o parceiro usa todo mês (*Relatórios Prestação de Contas*) e responde, para um período: o que foi **contabilizado**, o que ficou **a pagar** e o que foi **pago**.

**Os três quadros são um cálculo só** (`core/relatorio/despesasPeriodo.ts`). Calculá-los em separado daria três respostas que se contradizem num centavo — e a contradição iria para o documento assinado pelo dirigente. A função é pura e travada por `tests/despesasPeriodo.test.ts` (11 checagens, sem banco).

- **São duas datas, e nenhuma basta sozinha.** *Contabilizada* é pela data do documento; *paga*, pela do pagamento. A nota de dezembro quitada em janeiro é despesa de dezembro **e** desembolso de janeiro — é o exemplo que o próprio formulário do TCESP usa para justificar as colunas. Por isso a consulta tem dois braços (`dataEmissao` no período **ou** pagamento no período): com um só, metade do movimento sumiria.
- **O mesmo cálculo preenche o anexo oficial.** Os totais já saem nas quatro colunas do RP-06/08/10/12/14: **(H)** anteriores pagas no período, **(I)** contabilizadas e pagas nele, **(J = H + I)** e *a pagar*. O relatório do dia a dia é a versão analítica do que o anexo pede somado por categoria — uma consulta serve aos dois.
- **O saldo é o do fechamento, não o de hoje.** Pagamento feito depois do período não apaga a dívida que existia no último dia dele: relido meses depois, o quadro precisa dar o mesmo número que deu quando foi assinado.
- **A parcela, não a nota inteira.** Dentro de um ajuste, a nota rateada entra pela fatia dele — pelo mesmo `ratearValor` do lançamento e do teto do pagamento. Duas contas para o mesmo valor divergiriam no centavo do maior resto, e o relatório deixaria de fechar com o que foi pago. Os pagamentos também são recortados pelo ajuste: trazer os das outras parcerias inflaria o desembolso.
- **O "código do pagamento do extrato" vem da conciliação** — é o identificador do banco na linha conciliada. O quadro de comprovantes o exige, e ele só existe porque alguém conciliou: é o primeiro lugar em que a conciliação paga por si mesma.
- **"Número página" fica em branco de propósito.** É a página do documento no dossiê encadernado, e o número só existe quando a prestação inteira é gerada em arquivo — hoje preenchida à mão na impressão. Omitir a coluna mudaria um formulário que a equipe já conhece; preenchê-la com qualquer coisa seria inventar a numeração do processo.
- **Provisões não aparecem**, e o documento que as pediu já dizia "a ser implementado". Linha zerada com rótulo oficial faria o leitor supor que o sistema apurou e deu zero — pior que a ausência.
- **Período, não exercício**, e o filtro de ano some nesta aba: mostrar os dois faria o usuário preencher um campo que o relatório ignora, e depois duvidar do número. Abre no **mês corrente** — é o fechamento que a entidade monta.

**Falta, em ordem:** o CONCILIANDO (saldo bancário anterior e dos extratos, que o leitor de OFX ainda não captura, e "outros desembolsos", que não tem onde ser lançado); a **fonte de recurso na despesa**, que o anexo exige para emitir uma via por verba (Tesouro 01, Estadual 02, Federal 05); e o **Demonstrativo Integral** — um gerador só, cinco vocabulários, escolhido pelo `tipoAjuste`, porque RP-06 e RP-12 são estruturalmente idênticos.

### Contas a pagar — pela data de vencimento

Aba **Contas a pagar** (`GET /relatorios/contas-a-pagar`). Responde "o que pagamos semana que vem / no mês que vem?". Nasce de `DocumentoFiscal.dataVencimento`, campo **opcional** do lançamento da despesa — controle interno, não transmitido. Cálculo puro em `core/relatorio/contasAPagar.ts` (`tests/contasAPagar.test.ts`, sem banco); atalhos de janela em `pages/Relatorios/janelasVencimento.ts`, com teste.

- **O valor devido é o líquido**, não o bruto: as retenções vão ao fisco pela guia. Com o bruto, toda nota com retenção ficaria "parcialmente paga" para sempre. É por isso que este relatório e os quadros do período usam bases diferentes, e não é divergência.
- **Paga vence tudo**: nota quitada não é "vencida", mesmo com vencimento passado. Tolerância de meio centavo.
- **Rateada:** com ajuste, a parcela dele e só os pagamentos dele; sem ajuste, a soma das fatias das **parcerias** — a do recurso próprio não é paga aqui e deixaria a nota eternamente em aberto.
- **O que a janela não alcança vem sempre à parte** (`fora`): vencidas em aberto e em aberto sem vencimento. "O que pago semana que vem" não pode esconder o que já venceu, e nota sem vencimento não cai em janela nenhuma.
- **Ausente preserva, vazio apaga.** Dois formulários gravam a nota e nem todos mostram o campo; o `validar` deixa `undefined` passar para o Prisma não tocar na coluna. Vencimento antes da emissão é recusado (422).
- **"Hoje" vem da tela** (o dia local do usuário, o mesmo dos atalhos); sem ele, é o dia de São Paulo — `toISOString` depois das 21h já é amanhã. A semana dos atalhos vai de segunda a domingo.

## Transparência

`/transparencia` — relação das parcerias para publicação no portal do órgão (Lei 13.019/2014, art. 10): data e identificação do instrumento, OSC e CNPJ, objeto, valor, vigência e situação da prestação de contas.

**A tela não publica nada.** Reúne o conteúdo e aponta o que falta; publicar segue sendo ato do órgão no portal oficial. Sugerir o contrário daria sensação falsa de conformidade.

- **A lista de pendências é o valor da tela.** A relação de parcerias qualquer sistema produz — dizer *qual delas está irregular* é o que evita a notificação do Tribunal. As regras estão em `ListarTransparenciaUseCase.pendenciasDe`.
- A situação vem da **prestação mais recente** de cada ajuste (art. 10, VII).
- Export em CSV com `;` e BOM — abre direto no Excel em português, que costuma ser a etapa seguinte da publicação.
- Recurso `TRANSPARENCIA`, faixa Consulta basta.

### Relatório para publicar (`/transparencia/relatorio`)

Botão **Relatório / PDF** na tela. Documento formal — cabeçalho institucional, base legal, resumo (parcerias, valor global, quantas têm prestação), tabela de 7 colunas com rodapé de total e linha de assinatura —, impresso pelo navegador (`window.print()` → salvar em PDF).

- **As pendências ficam de fora, de propósito.** A tela serve para caçá-las; o relatório é o que vai ao portal e ao processo, e publicar a própria lista de irregularidades não é o objetivo.
- **Sem variantes `dark:`.** É a folha de papel na tela, como um visualizador de PDF: no modo escuro o documento continua branco e o que se vê é o que sai na impressora. Com tema, quem trabalha no escuro imprimiria texto claro sobre papel branco — o navegador não imprime o fundo.
- O cabeçalho só nomeia o órgão quando **todas** as parcerias são do mesmo (`orgaoNome`, vindo de `Ajuste.cliente.nome`); com vários, um nome só seria mentira.
- O `@media print` do `index.css` é compartilhado com o Espelho; `print:!pl-0` no `AppLayout` tira o recuo do menu escondido.
