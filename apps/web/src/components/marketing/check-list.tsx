import { CheckIcon } from "@/components/ui";
import { cn } from "@/lib/cn";

/** A list with check marks (deliverables, focus areas). The icon is decorative. */
export function CheckList({ items, className }: { items: string[]; className?: string }) {
  return (
    <ul className={cn("flex flex-col gap-2", className)}>
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2">
          <CheckIcon className="mt-0.5 text-blue" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
