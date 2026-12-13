import { execSync } from "node:child_process";

/** Creates the test accounts and clears the admin's two-factor setup before every run. */
export default function globalSetup() {
  execSync("pnpm db:seed:e2e", { stdio: "inherit" });
}
