import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { findReusableAssessment } from "@/modules/assessments/repository";

/** The 24-hour reuse is per page address, not per website (decisions 0012 and 0018). */
const db = getDb();
const now = Date.now();
const since = new Date(now - 24 * 3600_000);

async function measured(normalizedUrl: string, hoursAgo: number, isPartial = false) {
  const website = await db.website.create({ data: { inputUrl: normalizedUrl, normalizedUrl, host: "reuse.example.test" } });
  await db.assessment.create({
    data: {
      websiteId: website.id,
      status: "SCORED",
      locale: "en",
      isPartial,
      measuredAt: new Date(now - hoursAgo * 3600_000),
      expiresAt: new Date(now + 24 * 3600_000), // Nobody asked for the report.
      accessTokenHash: randomUUID().replaceAll("-", "").padEnd(64, "0"),
    },
  });
}

describe("24-hour reuse", () => {
  beforeAll(async () => {
    await measured("https://reuse.example.test/", 1);
    await measured("https://reuse.example.test/old", 25);
    await measured("https://reuse.example.test/partial", 1, true);
  });
  afterAll(async () => {
    await db.website.deleteMany({ where: { host: "reuse.example.test" } });
    await db.$disconnect();
  });

  it.each([
    ["/", true],
    ["/shop", false],
    ["/old", false],
    ["/partial", false],
  ])("%s is reused: %s", async (path, reused) => {
    expect((await findReusableAssessment(`https://reuse.example.test${path}`, since)) !== null).toBe(reused);
  });
});
