import { headers } from "next/headers";
import { CSP_NONCE_HEADER } from "@/lib/csp";
import { serializeJsonLd } from "./serialize";

/**
 * Structured data for search engines (schema.org JSON-LD). The JSON is escaped so content
 * from the database cannot close the script element (docs/SECURITY.md section 10).
 */
export async function JsonLd({ data }: { data: Record<string, unknown> }) {
  const nonce = (await headers()).get(CSP_NONCE_HEADER) ?? undefined;
  return (
    <script
      type="application/ld+json"
      nonce={nonce}
      // Safe: serializeJsonLd escapes "<", so the value can never contain "</script>".
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
