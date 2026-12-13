/**
 * Background job entry of the assessments module, for the web worker only (no UI exports).
 * See eslint.config.mjs: the worker may import `@/modules/<name>/jobs`.
 */
export { sweepAssessments } from "./service";
