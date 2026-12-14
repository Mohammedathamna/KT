import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A white block on an admin page with its own heading (lead, proposal and project pages). */
export function Panel({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("flex flex-col gap-4 rounded-xl bg-white p-5", className)} aria-label={title}>
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

/** One label and value row inside a `<dl>`. */
export function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[10rem_1fr] gap-2">
      <dt className="text-slate">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
