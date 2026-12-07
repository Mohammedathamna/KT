import type { NodeOptions } from "@sentry/node";

/**
 * Shared Sentry settings for the Next.js server and the worker.
 * Privacy first (docs/SECURITY.md sections 11 and 12): no user data, cookies,
 * headers, bodies, query strings, query results or local variables are sent.
 */
export const sentryPrivacyOptions = {
  tracesSampleRate: 0,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    graphQL: { document: false, variables: false },
    genAI: { inputs: false, outputs: false },
    mcp: { inputs: false, outputs: false },
    databaseQueryData: false,
    queues: false,
    stackFrameVariables: false,
  },
} satisfies NodeOptions;
