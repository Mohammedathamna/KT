import type { components } from "@keep-track/assessment-contract";
import { getServerEnv } from "@/lib/env";

/**
 * Calls to the assessment service's internal API (OpenAPI contract in
 * packages/assessment-contract, ARCHITECTURE.md 5.5). The service runs on the private network;
 * every call carries the service token. Website addresses are never fetched by the web app.
 */

type Schemas = components["schemas"];
export type EngineRequest = Schemas["AssessmentRequest"];
export type EngineStatus = Schemas["StatusResponse"];
export type EngineUrlCheck = Schemas["UrlCheckResponse"];

const TIMEOUT_MS = 10_000;

export class EngineUnavailableError extends Error {
  constructor(readonly status: number | null) {
    super(`Assessment service unavailable (${status ?? "network"})`);
  }
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<{ status: number; data: T | null }> {
  const env = getServerEnv();
  let response: Response;
  try {
    response = await fetch(`${env.ASSESSMENT_SERVICE_URL.replace(/\/+$/, "")}/v1${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${env.ASSESSMENT_SERVICE_TOKEN}`,
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
      redirect: "error",
    });
  } catch {
    throw new EngineUnavailableError(null);
  }
  if (response.status >= 500 || response.status === 401 || response.status === 403) {
    throw new EngineUnavailableError(response.status);
  }
  const data = response.headers.get("content-type")?.includes("application/json") ? ((await response.json()) as T) : null;
  return { status: response.status, data };
}

/** Queues an assessment. The service answers 202, or 409 when the job already exists (a retry). */
export async function submitToEngine(request: EngineRequest): Promise<"accepted" | "refused"> {
  const { status } = await call<unknown>("POST", "/assessments", request);
  return status === 202 || status === 409 ? "accepted" : "refused";
}

export async function engineStatus(assessmentId: string): Promise<EngineStatus | null> {
  const { status, data } = await call<EngineStatus>("GET", `/assessments/${assessmentId}`);
  return status === 200 ? data : null;
}

/** Checks an address (normalization, DNS, every address public) without fetching it. */
export async function checkUrlWithEngine(url: string): Promise<EngineUrlCheck | null> {
  const { status, data } = await call<EngineUrlCheck>("POST", "/url-check", { url });
  return status === 200 ? data : null;
}
