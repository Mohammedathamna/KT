import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/cn";
import type { CaseStudyLabel } from "../rules";

/**
 * Visible label for concept projects and internal demos (docs/DATABASE.md 4.6). Client
 * projects carry none. Navy text on cyan is an approved contrast pair.
 */
export async function ContentLabel({ label, className }: { label: CaseStudyLabel; className?: string }) {
  const t = await getTranslations("labels");
  return (
    <span className={cn("inline-flex w-fit items-center rounded-full bg-cyan px-3 py-1 text-xs font-semibold text-navy", className)}>
      {t(label)}
    </span>
  );
}
