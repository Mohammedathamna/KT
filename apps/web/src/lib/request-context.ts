/**
 * Who is calling, for rate limits and the audit log. The address comes from the reverse
 * proxy's X-Forwarded-For header (its first entry). The hosting setup must make the proxy
 * overwrite that header, so a client cannot choose its own address (docs/SECURITY.md section 4).
 */
export interface RequestContext {
  ip: string | null;
  userAgent: string | null;
}

export function requestContextFromHeaders(headers: Pick<Headers, "get">): RequestContext {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || headers.get("x-real-ip")?.trim() || null;
  const userAgent = headers.get("user-agent")?.slice(0, 512) ?? null;
  return { ip, userAgent };
}
