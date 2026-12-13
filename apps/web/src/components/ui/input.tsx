import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";

interface InputProps extends Omit<ComponentProps<"input">, "id"> {
  /** Visible label. Every field has one (no placeholder-only fields). */
  label: string;
  /** Help text shown under the field. */
  hint?: string | undefined;
  /** Validation message. When set, the field is marked invalid for assistive technology. */
  error?: string | undefined;
}

/** Text input with a visible label, optional hint and accessible error message. */
export function Input({ label, hint, error, className, ...props }: InputProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-navy">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          "min-h-11 rounded-lg border bg-white px-3 text-base text-navy",
          error ? "border-error" : "border-slate",
        )}
        {...props}
      />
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
