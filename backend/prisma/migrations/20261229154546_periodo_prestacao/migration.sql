-- CreateEnum
CREATE TYPE "SituacaoPeriodoPrestacao" AS ENUM ('ABERTO', 'FECHADO');

-- AlterTable
ALTER TABLE "Ajuste" ADD COLUMN     "competenciaFinal" VARCHAR(7),
ADD COLUMN     "competenciaInicial" VARCHAR(7);

-- CreateTable
CREATE TABLE "PeriodoPrestacao" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "ajusteId" UUID NOT NULL,
    "inicio" DATE NOT NULL,
    "fim" DATE NOT NULL,
    "situacao" "SituacaoPeriodoPrestacao" NOT NULL DEFAULT 'ABERTO',
    "observacao" TEXT,
    "fechadoEm" TIMESTAMP(3),
    "fechadoPor" UUID,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PeriodoPrestacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PeriodoPrestacao_clienteId_ajusteId_idx" ON "PeriodoPrestacao"("clienteId", "ajusteId");

-- CreateIndex
CREATE UNIQUE INDEX "PeriodoPrestacao_ajusteId_inicio_key" ON "PeriodoPrestacao"("ajusteId", "inicio");

-- AddForeignKey
ALTER TABLE "PeriodoPrestacao" ADD CONSTRAINT "PeriodoPrestacao_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodoPrestacao" ADD CONSTRAINT "PeriodoPrestacao_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

