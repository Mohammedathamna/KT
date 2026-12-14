"use client";

import { Button } from "./button";

/** Opens the browser's print dialog to save the page as a PDF (decisions 0013 and 0015). */
export function PrintButton({ label }: { label: string }) {
  return (
    <Button type="button" variant="secondary" className="w-fit print:hidden" onClick={() => window.print()}>
      {label}
    </Button>
  );
}
