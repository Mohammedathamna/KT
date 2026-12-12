/** JSON for a script element: "<" becomes <, so "</script>" or "<!--" cannot appear. */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
