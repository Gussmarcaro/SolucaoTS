-- AlterTable
ALTER TABLE "DocumentoFiscal" ADD COLUMN     "dataVencimento" DATE;

-- CreateIndex
CREATE INDEX "DocumentoFiscal_clienteId_dataVencimento_idx" ON "DocumentoFiscal"("clienteId", "dataVencimento");

