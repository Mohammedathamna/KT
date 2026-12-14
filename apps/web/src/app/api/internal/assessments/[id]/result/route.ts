import { receiveAssessmentResult } from "@/modules/assessments";

/**
 * Result callback from the assessment service (ARCHITECTURE.md 5.5, decision 0012 item 6).
 * Only the signature decides who may call it; it must be reachable from the service's private
 * network only (hosting setup, M7). The raw body is read once: the signature covers its exact bytes.
 */

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 1_000_000;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BODY_BYTES) return Response.json({ ok: false }, { status: 413 });
  const body = await readLimited(request, MAX_BODY_BYTES);
  if (body === null) return Response.json({ ok: false }, { status: 413 });

  const outcome = await receiveAssessmentResult({
    assessmentId: id,
    body,
    timestamp: request.headers.get("x-kt-timestamp"),
    signature: request.headers.get("x-kt-signature"),
  });
  return Response.json(outcome.body, { status: outcome.status, headers: { "Cache-Control": "no-store" } });
}

/** Reads the body as text, stopping once it passes `limit` bytes (also without Content-Length). */
async function readLimited(request: Request, limit: number): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
