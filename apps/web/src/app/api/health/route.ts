/**
 * Liveness: the process is up and can serve requests. No dependency checks,
 * so a database outage does not make the orchestrator restart the app.
 */
export const dynamic = "force-dynamic";

export function GET(): Response {
  return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
}
