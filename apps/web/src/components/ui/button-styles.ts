import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "onDark";
export type ButtonSize = "md" | "lg";

/**
 * Button styles shared by <Button> and <ButtonLink>.
 * Colors use only approved contrast pairs (packages/design-tokens).
 * Minimum height 44px for touch targets (WCAG 2.5.5).
 */
const base =
  "inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap " +
  "transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

const variants: Record<ButtonVariant, string> = {
  // white on blue (text pair)
  primary: "bg-blue text-white hover:bg-navy",
  // navy on white with navy border
  secondary: "border border-navy bg-white text-navy hover:bg-gray-light",
  // blue on white/gray (text pair)
  ghost: "text-blue underline-offset-4 hover:underline",
  // white on navy with light border, for dark sections
  onDark: "border border-gray-light text-white hover:bg-white hover:text-navy",
};

const sizes: Record<ButtonSize, string> = {
  md: "min-h-11 px-5 text-sm",
  lg: "min-h-12 px-6 text-base",
};

export function buttonClasses(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string): string {
  return cn(base, variants[variant], sizes[size], className);
}
