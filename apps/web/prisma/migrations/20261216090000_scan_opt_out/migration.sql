-- CreateTable
CREATE TABLE "ScanOptOut" (
    "id" UUID NOT NULL,
    "host" VARCHAR(253) NOT NULL,
    "note" VARCHAR(500),
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScanOptOut_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ScanOptOut_host_key" ON "ScanOptOut"("host");

-- AddForeignKey
ALTER TABLE "ScanOptOut" ADD CONSTRAINT "ScanOptOut_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Hosts are stored normalized: lowercase, without "www." (rules.ts, optOutHost).
ALTER TABLE "ScanOptOut" ADD CONSTRAINT "ScanOptOut_host_check" CHECK ("host" = lower("host") AND "host" NOT LIKE 'www.%');
