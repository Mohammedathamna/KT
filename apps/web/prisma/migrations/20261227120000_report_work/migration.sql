-- Durable report work (decision 0018): the request to write or send a report is saved with
-- the report itself, so losing the queue never loses the work.

-- AlterTable
ALTER TABLE "AIReport" ADD COLUMN     "deliveryStartedAt" TIMESTAMP(3),
ADD COLUMN     "leaseToken" UUID,
ADD COLUMN     "leaseUntil" TIMESTAMP(3),
ADD COLUMN     "workAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "workQueuedAt" TIMESTAMP(3),
ADD COLUMN     "workRequestedAt" TIMESTAMP(3),
ADD COLUMN     "workRequestedById" UUID;

-- CreateIndex
CREATE INDEX "AIReport_workRequestedAt_idx" ON "AIReport"("workRequestedAt");

-- AddForeignKey
ALTER TABLE "AIReport" ADD CONSTRAINT "AIReport_workRequestedById_fkey" FOREIGN KEY ("workRequestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Reports already waiting when this is applied: writing can safely start again.
UPDATE "AIReport" SET "workRequestedAt" = CURRENT_TIMESTAMP WHERE "status" = 'GENERATING';
-- An approved report may have been emailed just before its status was saved. Nobody can tell
-- from the old columns, so the team decides (the admin shows "Send again").
UPDATE "AIReport" SET "failureReason" = 'email_uncertain' WHERE "status" = 'APPROVED';
