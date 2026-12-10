import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

/**
 * Text wordmark until the official logo files exist (decision 0007: a production
 * version of the KT logo is still needed). Replace the contents with the SVG logo then.
 * "Keep Track" is never translated, so it is always marked as English, left to right.
 */
export function Logo({ label, tone = "light" }: { label: string; tone?: "light" | "dark" }) {
  return (
    <Link
      href="/"
      aria-label={label}
      className={cn("inline-flex min-h-11 items-center text-xl font-bold tracking-tight", tone === "dark" ? "text-white" : "text-navy")}
    >
      <span lang="en" dir="ltr">
        Keep Track
      </span>
    </Link>
  );
}
