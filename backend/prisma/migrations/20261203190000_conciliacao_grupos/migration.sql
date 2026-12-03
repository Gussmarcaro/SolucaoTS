-- Conciliação de muitos para muitos: o vínculo 1:1 (LancamentoExtrato.pagamentoId
-- / receitaId) dá lugar ao ConciliacaoGrupo. As conciliações já feitas são
-- COPIADAS para grupos antes de as colunas antigas saírem — nesta ordem, para
-- nenhuma se perder.

-- 1. A estrutura nova.
CREATE TABLE "ConciliacaoGrupo" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "observacao" TEXT,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ConciliacaoGrupo_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ConciliacaoGrupo_clienteId_numero_key" ON "ConciliacaoGrupo"("clienteId", "numero");
ALTER TABLE "ConciliacaoGrupo" ADD CONSTRAINT "ConciliacaoGrupo_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LancamentoExtrato" ADD COLUMN "grupoId" UUID;
ALTER TABLE "Pagamento" ADD COLUMN "conciliacaoGrupoId" UUID;
ALTER TABLE "Receita" ADD COLUMN "conciliacaoGrupoId" UUID;

-- 2. As conciliações existentes viram grupos: um grupo por lançamento, com
--    todas as linhas do extrato que apontavam para ele. Numerados por órgão,
--    na ordem em que foram conciliados.
CREATE TEMP TABLE "_grupos_migrados" AS
SELECT gen_random_uuid() AS id,
       p."clienteId",
       p.lanc,
       p.eh_pagamento,
       p.quando,
       ROW_NUMBER() OVER (PARTITION BY p."clienteId" ORDER BY p.quando NULLS LAST, p.lanc) AS numero
FROM (
  SELECT "clienteId",
         COALESCE("pagamentoId", "receitaId") AS lanc,
         ("pagamentoId" IS NOT NULL) AS eh_pagamento,
         MIN("conciliadoEm") AS quando
  FROM "LancamentoExtrato"
  WHERE "pagamentoId" IS NOT NULL OR "receitaId" IS NOT NULL
  GROUP BY 1, 2, 3
) p;

INSERT INTO "ConciliacaoGrupo" ("id", "clienteId", "numero", "observacao", "criadoEm")
SELECT id, "clienteId", numero, 'Conciliação 1:1 anterior ao grupo', COALESCE(quando, CURRENT_TIMESTAMP)
FROM "_grupos_migrados";

UPDATE "LancamentoExtrato" e SET "grupoId" = m.id
FROM "_grupos_migrados" m
WHERE e."clienteId" = m."clienteId" AND COALESCE(e."pagamentoId", e."receitaId") = m.lanc;

UPDATE "Pagamento" p SET "conciliacaoGrupoId" = m.id
FROM "_grupos_migrados" m WHERE m.eh_pagamento AND p.id = m.lanc;

UPDATE "Receita" r SET "conciliacaoGrupoId" = m.id
FROM "_grupos_migrados" m WHERE NOT m.eh_pagamento AND r.id = m.lanc;

DROP TABLE "_grupos_migrados";

-- 3. Só agora o vínculo antigo sai.
ALTER TABLE "LancamentoExtrato" DROP CONSTRAINT "LancamentoExtrato_pagamentoId_fkey";
ALTER TABLE "LancamentoExtrato" DROP CONSTRAINT "LancamentoExtrato_receitaId_fkey";
ALTER TABLE "LancamentoExtrato" DROP COLUMN "pagamentoId", DROP COLUMN "receitaId";

-- 4. As amarrações novas.
CREATE INDEX "LancamentoExtrato_grupoId_idx" ON "LancamentoExtrato"("grupoId");
ALTER TABLE "LancamentoExtrato" ADD CONSTRAINT "LancamentoExtrato_grupoId_fkey" FOREIGN KEY ("grupoId") REFERENCES "ConciliacaoGrupo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Pagamento" ADD CONSTRAINT "Pagamento_conciliacaoGrupoId_fkey" FOREIGN KEY ("conciliacaoGrupoId") REFERENCES "ConciliacaoGrupo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Receita" ADD CONSTRAINT "Receita_conciliacaoGrupoId_fkey" FOREIGN KEY ("conciliacaoGrupoId") REFERENCES "ConciliacaoGrupo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
