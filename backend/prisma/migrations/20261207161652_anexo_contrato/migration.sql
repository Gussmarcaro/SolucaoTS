-- AlterEnum
ALTER TYPE "TipoAnexo" ADD VALUE 'CONTRATO';

-- AlterTable
ALTER TABLE "Anexo" ADD COLUMN     "contratoFirmadoId" UUID;

-- CreateIndex
CREATE INDEX "Anexo_contratoFirmadoId_idx" ON "Anexo"("contratoFirmadoId");

-- AddForeignKey
ALTER TABLE "Anexo" ADD CONSTRAINT "Anexo_contratoFirmadoId_fkey" FOREIGN KEY ("contratoFirmadoId") REFERENCES "ContratoFirmado"("id") ON DELETE CASCADE ON UPDATE CASCADE;

