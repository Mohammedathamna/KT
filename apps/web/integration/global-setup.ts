import { execSync } from "node:child_process";
import pg from "pg";
import "./env";

/** Creates the empty test database and applies every migration to it. */
export default async function setup(): Promise<void> {
  const url = new URL(process.env.DATABASE_URL!);
  const name = decodeURIComponent(url.pathname.slice(1));
  if (!/^[A-Za-z0-9_-]+_integration_test$/.test(name)) throw new Error("Unexpected test database name");
  const admin = new URL(url);
  admin.pathname = "/postgres";
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await client.query(`CREATE DATABASE "${name}"`);
  } finally {
    await client.end();
  }
  execSync("pnpm exec prisma migrate deploy", { env: process.env, stdio: ["ignore", "ignore", "inherit"] });
}
