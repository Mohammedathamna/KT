"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Reloads the server-rendered status every few seconds while the assessment runs, and stops
 * after 15 minutes (the visitor can still reload the page; the worker marks it failed at 30).
 */
export function AutoRefresh({ everyMs = 5000, forMs = 15 * 60 * 1000 }: { everyMs?: number; forMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - started > forMs) {
        window.clearInterval(timer);
        return;
      }
      router.refresh();
    }, everyMs);
    return () => window.clearInterval(timer);
  }, [router, everyMs, forMs]);
  return null;
}
