import { defineConfig } from "tsup";

// Bundles the background worker into dist/worker.js. Dependencies from
// node_modules stay external and are installed in the worker image.
export default defineConfig({
  entry: { worker: "src/worker/index.ts" },
  format: ["esm"],
  platform: "node",
  target: "node22",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  splitting: false,
});
