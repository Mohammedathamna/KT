import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

/**
 * Module boundaries (docs/ARCHITECTURE.md section 4, decision 0001):
 * - other code imports a module only through its index (`@/modules/<name>`);
 * - the background worker may also use a module's `jobs` entry (`@/modules/<name>/jobs`),
 *   which holds no UI, so React components stay out of the worker bundle;
 * - UI (components and app pages/layouts) never imports the database client.
 */
const config = [
  ...nextVitals,
  ...nextTypeScript,
  {
    ignores: [".next/**", "dist/**", "node_modules/**", "src/generated/**", "next-env.d.ts"],
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/modules/*/*"],
              message: "Import a module only through its public index: @/modules/<name>.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/worker/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/modules/*/*", "!@/modules/*/jobs"],
              message: "The worker imports a module through @/modules/<name>/jobs or its index.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/components/**/*.{ts,tsx}", "src/app/**/*.tsx", "src/modules/*/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "@/lib/db", message: "UI must not access the database. Call a module service instead." },
            { name: "@/generated/prisma/client", message: "UI must not access the database." },
          ],
          patterns: [
            {
              group: ["@/modules/*/*"],
              message: "Import a module only through its public index: @/modules/<name>.",
            },
          ],
        },
      ],
    },
  },
];

export default config;
