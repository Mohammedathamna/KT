import type { ComponentProps } from "react";
import { controlClasses, FieldFrame, useFieldIds } from "./field";

interface SelectProps extends Omit<ComponentProps<"select">, "id"> {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  options: readonly { value: string; label: string }[];
}

/** Native select with a visible label (keyboard and screen-reader friendly by default). */
export function Select({ label, hint, error, options, className, ...props }: SelectProps) {
  const { id, hintId, errorId, describedBy } = useFieldIds(hint, error);
  return (
    <FieldFrame id={id} label={label} hint={hint} hintId={hintId} error={error} errorId={errorId} className={className}>
      <select
        // A new default (for example values shown again after a failed save) remounts the
        // element: React's form reset after an action would otherwise restore the first default.
        key={props.defaultValue === undefined ? undefined : String(props.defaultValue)}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={controlClasses(error)}
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FieldFrame>
  );
}
