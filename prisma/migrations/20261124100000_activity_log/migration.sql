-- CreateEnum
CREATE TYPE "ActivityAction" AS ENUM ('ORDER_CANCELLED', 'LINE_VOIDED', 'STOP_CANCELLED', 'REFUND_SENT', 'REFUND_FAILED', 'REFUND_EXTERNAL');

-- CreateTable
CREATE TABLE "ActivityEvent" (
    "id" TEXT NOT NULL,
    "truckId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorEmail" TEXT,
    "action" "ActivityAction" NOT NULL,
    "subject" TEXT NOT NULL,
    "amountCents" INTEGER,
    "detail" TEXT NOT NULL DEFAULT '',
    "orderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ActivityEvent_truckId_createdAt_idx" ON "ActivityEvent"("truckId", "createdAt");

-- AddForeignKey
ALTER TABLE "ActivityEvent" ADD CONSTRAINT "ActivityEvent_truckId_fkey" FOREIGN KEY ("truckId") REFERENCES "Truck"("id") ON DELETE CASCADE ON UPDATE CASCADE;

