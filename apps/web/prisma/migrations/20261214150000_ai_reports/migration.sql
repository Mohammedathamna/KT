-- M5: AI reports and share links (docs/DATABASE.md 4.4, decision 0013).
-- Generated with `prisma migrate diff`.

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('GENERATING', 'DRAFT', 'APPROVED', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "AIReport" (
    "id" UUID NOT NULL,
    "assessmentId" UUID NOT NULL,
    "locale" "Locale" NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'GENERATING',
    "content" JSONB,
    "originalContent" JSONB,
    "model" TEXT,
    "promptVersion" TEXT,
    "usage" JSONB NOT NULL DEFAULT '{}',
    "failureReason" TEXT,
    "generatedAt" TIMESTAMP(3),
    "editedById" UUID,
    "editedAt" TIMESTAMP(3),
    "approvedById" UUID,
    "approvedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportShareLink" (
    "id" UUID NOT NULL,
    "reportId" UUID NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "lastViewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportShareLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AIReport_assessmentId_key" ON "AIReport"("assessmentId");

-- CreateIndex
CREATE INDEX "AIReport_status_createdAt_idx" ON "AIReport"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReportShareLink_tokenHash_key" ON "ReportShareLink"("tokenHash");

-- CreateIndex
CREATE INDEX "ReportShareLink_reportId_idx" ON "ReportShareLink"("reportId");

-- AddForeignKey
ALTER TABLE "AIReport" ADD CONSTRAINT "AIReport_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIReport" ADD CONSTRAINT "AIReport_editedById_fkey" FOREIGN KEY ("editedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIReport" ADD CONSTRAINT "AIReport_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportShareLink" ADD CONSTRAINT "ReportShareLink_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "AIReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
