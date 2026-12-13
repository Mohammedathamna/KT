import { type ReactNode, useId } from "react";
import { cn } from "@/lib/cn";

/** Shared label, hint and error wiring for form controls (see Input for the same pattern). */
export function useFieldIds(hint: string | undefined, error: string | undefined) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return { id, hintId, errorId, describedBy: [hintId, errorId].filter(Boolean).join(" ") || undefined };
}

export function FieldFrame({
  id,
  label,
  hint,
  hintId,
  error,
  errorId,
  className,
  children,
}: {
  id: string;
  label: ReactNode;
  hint: string | undefined;
  hintId: string | undefined;
  error: string | undefined;
  errorId: string | undefined;
  className: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-navy">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={hintId} className="text-sm text-slate">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export const controlClasses = (error: string | undefined) =>
  cn("min-h-11 rounded-lg border bg-white px-3 text-base text-navy", error ? "border-error" : "border-slate");
