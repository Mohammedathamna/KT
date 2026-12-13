-- M4: websites and assessments (docs/DATABASE.md 4.3, decision 0012).
-- Generated with `prisma migrate diff`, plus the check constraints at the end.

-- CreateEnum
CREATE TYPE "AssessmentTier" AS ENUM ('AUTOMATED', 'HUMAN_REVIEWED', 'PAID_DETAILED');

-- CreateEnum
CREATE TYPE "AssessmentStatus" AS ENUM ('QUEUED', 'RUNNING', 'SCORED', 'REPORTING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AssessmentUse" AS ENUM ('PUBLIC', 'STAFF');

-- CreateEnum
CREATE TYPE "ScoredCategory" AS ENUM ('PERFORMANCE', 'SEO', 'ACCESSIBILITY', 'MOBILE', 'TECHNICAL_QUALITY');

-- CreateEnum
CREATE TYPE "CategoryStatus" AS ENUM ('MEASURED', 'UNAVAILABLE');

-- CreateEnum
CREATE TYPE "FindingCategory" AS ENUM ('PERFORMANCE', 'SEO', 'ACCESSIBILITY', 'MOBILE', 'TECHNICAL_QUALITY', 'SECURITY', 'TECHNOLOGY');

-- CreateEnum
CREATE TYPE "FindingSeverity" AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO');

-- CreateTable
CREATE TABLE "Website" (
    "id" UUID NOT NULL,
    "leadId" UUID,
    "organizationId" UUID,
    "inputUrl" TEXT NOT NULL,
    "normalizedUrl" TEXT NOT NULL,
    "host" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Website_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Assessment" (
    "id" UUID NOT NULL,
    "websiteId" UUID NOT NULL,
    "leadId" UUID,
    "organizationId" UUID,
    "tier" "AssessmentTier" NOT NULL DEFAULT 'AUTOMATED',
    "status" "AssessmentStatus" NOT NULL DEFAULT 'QUEUED',
    "use" "AssessmentUse" NOT NULL DEFAULT 'PUBLIC',
    "locale" "Locale" NOT NULL,
    "requestedById" UUID,
    "accessTokenHash" CHAR(64) NOT NULL,
    "overallScore" INTEGER,
    "isPartial" BOOLEAN NOT NULL DEFAULT false,
    "scoringVersion" TEXT,
    "engineVersion" TEXT,
    "finalUrl" TEXT,
    "measuredAt" TIMESTAMP(3),
    "failureCode" TEXT,
    "limitations" JSONB NOT NULL DEFAULT '{}',
    "signals" JSONB NOT NULL DEFAULT '{}',
    "hostingCountry" CHAR(2),
    "resultAttempt" INTEGER,
    "reusedFromId" UUID,
    "queuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMP(3),
    "lastPolledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Assessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssessmentCategoryScore" (
    "id" UUID NOT NULL,
    "assessmentId" UUID NOT NULL,
    "category" "ScoredCategory" NOT NULL,
    "score" INTEGER,
    "weight" INTEGER NOT NULL,
    "status" "CategoryStatus" NOT NULL,

    CONSTRAINT "AssessmentCategoryScore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssessmentFinding" (
    "id" UUID NOT NULL,
    "assessmentId" UUID NOT NULL,
    "category" "FindingCategory" NOT NULL,
    "code" TEXT NOT NULL,
    "severity" "FindingSeverity" NOT NULL,
    "title" JSONB NOT NULL,
    "description" JSONB NOT NULL,
    "evidence" JSONB NOT NULL DEFAULT '{}',
    "source" TEXT NOT NULL,

    CONSTRAINT "AssessmentFinding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssessmentArtifact" (
    "id" UUID NOT NULL,
    "assessmentId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3),

    CONSTRAINT "AssessmentArtifact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Website_host_idx" ON "Website"("host");

-- CreateIndex
CREATE INDEX "Website_normalizedUrl_idx" ON "Website"("normalizedUrl");

-- CreateIndex
CREATE INDEX "Website_leadId_idx" ON "Website"("leadId");

-- CreateIndex
CREATE INDEX "Website_organizationId_idx" ON "Website"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "Assessment_accessTokenHash_key" ON "Assessment"("accessTokenHash");

-- CreateIndex
CREATE INDEX "Assessment_status_queuedAt_idx" ON "Assessment"("status", "queuedAt");

-- CreateIndex
CREATE INDEX "Assessment_leadId_idx" ON "Assessment"("leadId");

-- CreateIndex
CREATE INDEX "Assessment_organizationId_idx" ON "Assessment"("organizationId");

-- CreateIndex
CREATE INDEX "Assessment_websiteId_createdAt_idx" ON "Assessment"("websiteId", "createdAt");

-- CreateIndex
CREATE INDEX "Assessment_hostingCountry_idx" ON "Assessment"("hostingCountry");

-- CreateIndex
CREATE UNIQUE INDEX "AssessmentCategoryScore_assessmentId_category_key" ON "AssessmentCategoryScore"("assessmentId", "category");

-- CreateIndex
CREATE INDEX "AssessmentFinding_assessmentId_category_idx" ON "AssessmentFinding"("assessmentId", "category");

-- CreateIndex
CREATE INDEX "AssessmentFinding_code_idx" ON "AssessmentFinding"("code");

-- CreateIndex
CREATE UNIQUE INDEX "AssessmentArtifact_assessmentId_kind_key" ON "AssessmentArtifact"("assessmentId", "kind");

-- AddForeignKey
ALTER TABLE "Website" ADD CONSTRAINT "Website_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Website" ADD CONSTRAINT "Website_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_websiteId_fkey" FOREIGN KEY ("websiteId") REFERENCES "Website"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentCategoryScore" ADD CONSTRAINT "AssessmentCategoryScore_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentFinding" ADD CONSTRAINT "AssessmentFinding_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentArtifact" ADD CONSTRAINT "AssessmentArtifact_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A website belongs to a lead, an organization, or both (DATABASE.md 4.3).
ALTER TABLE "Website" ADD CONSTRAINT "Website_owner_check" CHECK ("leadId" IS NOT NULL OR "organizationId" IS NOT NULL);
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_owner_check" CHECK ("leadId" IS NOT NULL OR "organizationId" IS NOT NULL);

-- Scores are 0-100.
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_overallScore_check" CHECK ("overallScore" IS NULL OR "overallScore" BETWEEN 0 AND 100);
ALTER TABLE "AssessmentCategoryScore" ADD CONSTRAINT "AssessmentCategoryScore_score_check" CHECK ("score" IS NULL OR "score" BETWEEN 0 AND 100);
