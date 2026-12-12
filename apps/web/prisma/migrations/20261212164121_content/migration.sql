-- CreateEnum
CREATE TYPE "ContentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CaseStudyKind" AS ENUM ('CLIENT_PROJECT', 'CONCEPT', 'INTERNAL_DEMO');

-- CreateTable
CREATE TABLE "CaseStudy" (
    "id" UUID NOT NULL,
    "kind" "CaseStudyKind" NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "clientPermissionAt" TIMESTAMP(3),
    "measuredOutcomes" JSONB,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CaseStudy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaseStudyTranslation" (
    "id" UUID NOT NULL,
    "caseStudyId" UUID NOT NULL,
    "locale" "Locale" NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "projectType" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "challenge" TEXT NOT NULL,
    "solution" TEXT NOT NULL,
    "body" TEXT,
    "seoTitle" TEXT,
    "seoDescription" TEXT,

    CONSTRAINT "CaseStudyTranslation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InsightPost" (
    "id" UUID NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InsightPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InsightPostTranslation" (
    "id" UUID NOT NULL,
    "postId" UUID NOT NULL,
    "locale" "Locale" NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "seoTitle" TEXT,
    "seoDescription" TEXT,

    CONSTRAINT "InsightPostTranslation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CaseStudy_status_publishedAt_idx" ON "CaseStudy"("status", "publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CaseStudyTranslation_locale_slug_key" ON "CaseStudyTranslation"("locale", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "CaseStudyTranslation_caseStudyId_locale_key" ON "CaseStudyTranslation"("caseStudyId", "locale");

-- CreateIndex
CREATE INDEX "InsightPost_status_publishedAt_idx" ON "InsightPost"("status", "publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "InsightPostTranslation_locale_slug_key" ON "InsightPostTranslation"("locale", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "InsightPostTranslation_postId_locale_key" ON "InsightPostTranslation"("postId", "locale");

-- AddForeignKey
ALTER TABLE "CaseStudyTranslation" ADD CONSTRAINT "CaseStudyTranslation_caseStudyId_fkey" FOREIGN KEY ("caseStudyId") REFERENCES "CaseStudy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsightPostTranslation" ADD CONSTRAINT "InsightPostTranslation_postId_fkey" FOREIGN KEY ("postId") REFERENCES "InsightPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Content rules enforced by the database as well as the content module (docs/DATABASE.md 4.6).
-- Prisma does not model CHECK constraints; they live only in this migration.
ALTER TABLE "CaseStudy" ADD CONSTRAINT "CaseStudy_client_permission_check"
  CHECK ("kind" <> 'CLIENT_PROJECT' OR "clientPermissionAt" IS NOT NULL);
ALTER TABLE "CaseStudy" ADD CONSTRAINT "CaseStudy_published_at_check"
  CHECK ("status" <> 'PUBLISHED' OR "publishedAt" IS NOT NULL);
ALTER TABLE "InsightPost" ADD CONSTRAINT "InsightPost_published_at_check"
  CHECK ("status" <> 'PUBLISHED' OR "publishedAt" IS NOT NULL);
