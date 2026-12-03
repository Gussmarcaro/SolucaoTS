-- CreateTable
CREATE TABLE "TransferenciaConta" (
    "id" UUID NOT NULL,
    "clienteId" UUID NOT NULL,
    "ajusteId" UUID NOT NULL,
    "data" DATE NOT NULL,
    "valor" DECIMAL(15,2) NOT NULL,
    "origemContaId" UUID NOT NULL,
    "destinoContaId" UUID NOT NULL,
    "descricao" TEXT,
    "grupoOrigemId" UUID,
    "grupoDestinoId" UUID,
    "criadoPor" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TransferenciaConta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TransferenciaConta_clienteId_data_idx" ON "TransferenciaConta"("clienteId", "data");

-- CreateIndex
CREATE INDEX "TransferenciaConta_ajusteId_data_idx" ON "TransferenciaConta"("ajusteId", "data");

-- AddForeignKey
ALTER TABLE "TransferenciaConta" ADD CONSTRAINT "TransferenciaConta_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferenciaConta" ADD CONSTRAINT "TransferenciaConta_ajusteId_fkey" FOREIGN KEY ("ajusteId") REFERENCES "Ajuste"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferenciaConta" ADD CONSTRAINT "TransferenciaConta_origemContaId_fkey" FOREIGN KEY ("origemContaId") REFERENCES "ContaBancaria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferenciaConta" ADD CONSTRAINT "TransferenciaConta_destinoContaId_fkey" FOREIGN KEY ("destinoContaId") REFERENCES "ContaBancaria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferenciaConta" ADD CONSTRAINT "TransferenciaConta_grupoOrigemId_fkey" FOREIGN KEY ("grupoOrigemId") REFERENCES "ConciliacaoGrupo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferenciaConta" ADD CONSTRAINT "TransferenciaConta_grupoDestinoId_fkey" FOREIGN KEY ("grupoDestinoId") REFERENCES "ConciliacaoGrupo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

