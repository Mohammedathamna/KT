import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type AlertTone = "success" | "error" | "info";

const tones: Record<AlertTone, string> = {
  // navy text on light backgrounds with a colored border: approved text pairs only.
  success: "border-blue bg-gray-light",
  error: "border-error bg-white",
  info: "border-slate bg-gray-light",
};

/**
 * A message after a form action. Errors use role="alert" (read out at once); other
 * messages use role="status" (read out politely).
 */
export function Alert({ tone = "info", className, ...props }: ComponentProps<"div"> & { tone?: AlertTone }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("rounded-lg border-s-4 p-4 text-sm text-navy", tones[tone], className)}
      {...props}
    />
  );
}
