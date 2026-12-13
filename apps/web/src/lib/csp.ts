/**
 * Content-Security-Policy (docs/SECURITY.md section 10, decision 0010).
 *
 * Scripts: only those carrying the per-request nonce ('strict-dynamic' lets them load their own
 * chunks). Next.js adds the nonce to its scripts automatically on dynamically rendered pages.
 * Styles: 'unsafe-inline' is allowed because UI libraries set inline styles (for example the
 * dialog's scroll lock); style injection is far less dangerous than script injection, and all
 * other sources stay locked to this origin.
 */
/** Request header through which the proxy hands the nonce to server components. */
export const CSP_NONCE_HEADER = "x-nonce";

export interface CspOptions {
  nonce: string;
  /** React needs eval in development for error overlays; never in production. */
  isDevelopment: boolean;
  /** Ask browsers to load http subresources over https. Off locally (no TLS on localhost). */
  upgradeInsecureRequests: boolean;
}

export function buildContentSecurityPolicy({ nonce, isDevelopment, upgradeInsecureRequests }: CspOptions): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    // Cloudflare Turnstile on public forms runs in its own frame (decision 0011).
    "frame-src https://challenges.cloudflare.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(upgradeInsecureRequests ? ["upgrade-insecure-requests"] : []),
  ];
  return directives.join("; ");
}

/** A fresh, unpredictable nonce for one request (128 bits, base64). */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}
