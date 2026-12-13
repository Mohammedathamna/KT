import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { Redis } from "ioredis";
import { ensurePasswordUser } from "../prisma/users";
import { signInAccountRateLimitKey } from "../src/modules/identity/rate-limit-keys";
import { e2eUsers } from "./fixtures/users";

/**
 * Test accounts for the end-to-end tests (local and CI databases only). The admin's
 * two-factor setup and their sign-in rate-limit counters are cleared on every run, so the
 * tests set two-factor up through the real flow and can run again straight away.
 * Refuses to run against staging or production.
 */
if ((process.env.APP_ENV ?? "local") !== "local") {
  throw new Error("Test users are only created when APP_ENV is local.");
}
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required.");

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
try {
  await ensurePasswordUser(db, { ...e2eUsers.admin, platformRole: "SUPER_ADMIN", resetTwoFactor: true });
  await ensurePasswordUser(db, { ...e2eUsers.customer, platformRole: null });
  if (process.env.REDIS_URL) {
    const redis = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1 });
    try {
      await redis.del(...Object.values(e2eUsers).map((user) => `rl:${signInAccountRateLimitKey(user.email)}`));
    } finally {
      redis.disconnect();
    }
  }
  console.log("End-to-end test users are ready.");
} finally {
  await db.$disconnect();
}
