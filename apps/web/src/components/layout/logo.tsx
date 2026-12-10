import { useId } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

/**
 * Connected KT monogram (decisions 0007 and 0009). Same shapes as
 * docs/brand/kt-monogram.svg; keep them in sync. Decorative here: the link has the name.
 */
export function Monogram({ className }: { className?: string }) {
  // Unique gradient id: the logo appears more than once per page (header and footer).
  const gradientId = useId();

  return (
    <svg viewBox="0 0 128 80" aria-hidden="true" focusable="false" className={cn("h-8 w-auto shrink-0", className)}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="80" x2="128" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2563EB" />
          <stop offset="1" stopColor="#06B6D4" />
        </linearGradient>
      </defs>
      <g fill={`url(#${gradientId})`}>
        <path d="M14 72 L30 72 L46 8 L30 8 Z" />
        <path d="M36 42 L64 8 L124 8 L114 24 L72 24 L46 52 Z" />
        <path d="M44 50 L56 40 L70 72 L52 72 Z" />
        <path d="M80 24 L97 24 L85 72 L68 72 Z" />
      </g>
    </svg>
  );
}

/**
 * Site logo: monogram and the "Keep Track" wordmark as live text (sharp at every size,
 * uses the brand font). "Keep Track" is never translated, so it is always English,
 * left to right; the logo keeps the same order in Arabic pages.
 */
export function Logo({ label, tone = "light" }: { label: string; tone?: "light" | "dark" }) {
  return (
    <Link
      href="/"
      aria-label={label}
      dir="ltr"
      className={cn(
        "inline-flex min-h-11 items-center gap-2.5 font-en text-xl font-bold tracking-tight",
        tone === "dark" ? "text-white" : "text-navy",
      )}
    >
      <Monogram />
      <span lang="en">Keep Track</span>
    </Link>
  );
}
