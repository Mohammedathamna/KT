-- Decision 0017: the public form starts a scan without contact details. The lead is created
-- when the visitor asks for the report, so until then a scan has no owner and an expiry date.
ALTER TABLE "Assessment"
    ADD COLUMN "businessType" "BusinessType",
    ADD COLUMN "country" VARCHAR(80),
    ADD COLUMN "expiresAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Assessment_expiresAt_idx" ON "Assessment"("expiresAt");

-- A scan either belongs to a lead or an organization, or it has a date on which it is deleted.
ALTER TABLE "Assessment" DROP CONSTRAINT "Assessment_owner_check";
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_owner_check"
    CHECK (("leadId" IS NULL AND "organizationId" IS NULL) = ("expiresAt" IS NOT NULL));

-- The website of an unclaimed scan has no owner either; it is deleted together with the scan.
ALTER TABLE "Website" DROP CONSTRAINT "Website_owner_check";
