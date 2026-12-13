import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { controlClasses, FieldFrame, useFieldIds } from "./field";

interface TextareaProps extends Omit<ComponentProps<"textarea">, "id"> {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
}

export function Textarea({ label, hint, error, className, rows = 5, ...props }: TextareaProps) {
  const { id, hintId, errorId, describedBy } = useFieldIds(hint, error);
  return (
    <FieldFrame id={id} label={label} hint={hint} hintId={hintId} error={error} errorId={errorId} className={className}>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(controlClasses(error), "py-2")}
        {...props}
      />
    </FieldFrame>
  );
}
