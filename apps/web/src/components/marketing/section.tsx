import type { ReactNode } from "react";
import { Container } from "@/components/ui";
import { cn } from "@/lib/cn";

/**
 * Page section backgrounds (homepage specification section 2: light sections for reading,
 * dark navy sections for emphasis). Text colors per tone use only approved contrast pairs.
 */
export type SectionTone = "white" | "gray" | "navy";

const backgrounds: Record<SectionTone, string> = {
  white: "bg-white text-navy",
  gray: "bg-gray-light text-navy",
  navy: "bg-navy text-white",
};

/** Secondary text: slate passes on white only; on gray it must stay navy. */
export const mutedText: Record<SectionTone, string> = {
  white: "text-slate",
  gray: "text-navy",
  navy: "text-gray-light",
};

/** Small uppercase label above headings: blue on light backgrounds, cyan on navy. */
export const eyebrowText: Record<SectionTone, string> = {
  white: "text-blue",
  gray: "text-blue",
  navy: "text-cyan",
};

interface SectionProps {
  tone?: SectionTone;
  /** id of the section's heading, so the region has an accessible name. */
  labelledBy: string;
  className?: string;
  children: ReactNode;
}

export function Section({ tone = "white", labelledBy, className, children }: SectionProps) {
  return (
    <section aria-labelledby={labelledBy} className={cn(backgrounds[tone], "py-16 lg:py-24", className)}>
      <Container>{children}</Container>
    </section>
  );
}

interface SectionHeadingProps {
  id: string;
  title: string;
  eyebrow?: string;
  intro?: string;
  tone?: SectionTone;
  align?: "start" | "center";
  className?: string;
}

/** Section title (h2) with an optional eyebrow and introduction. */
export function SectionHeading({ id, title, eyebrow, intro, tone = "white", align = "start", className }: SectionHeadingProps) {
  return (
    <div className={cn("flex max-w-3xl flex-col gap-3", align === "center" && "mx-auto items-center text-center", className)}>
      {eyebrow ? <p className={cn("text-sm font-semibold uppercase tracking-wide", eyebrowText[tone])}>{eyebrow}</p> : null}
      <h2 id={id} className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
        {title}
      </h2>
      {intro ? <p className={cn("text-lg text-pretty", mutedText[tone])}>{intro}</p> : null}
    </div>
  );
}
