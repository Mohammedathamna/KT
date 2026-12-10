import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** A bordered surface for grouped content (services, projects, insights). */
export function Card({ className, ...props }: ComponentProps<"article">) {
  return (
    <article className={cn("flex flex-col gap-3 rounded-xl border border-gray-light bg-white p-6 shadow-sm", className)} {...props} />
  );
}
