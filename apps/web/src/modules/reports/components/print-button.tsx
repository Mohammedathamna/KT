"use client";

import { Button } from "@/components/ui";

/** Opens the browser's print dialog, where the visitor can save the report as a PDF (decision 0013, item 7). */
export function PrintButton({ label }: { label: string }) {
  return (
    <Button type="button" variant="secondary" className="w-fit print:hidden" onClick={() => window.print()}>
      {label}
    </Button>
  );
}
