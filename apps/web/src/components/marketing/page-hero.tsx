import type { ReactNode } from "react";
import { Container } from "@/components/ui";

interface PageHeroProps {
  eyebrow: string;
  title: string;
  intro?: string;
  /** Labels, notices or actions under the introduction. */
  children?: ReactNode;
}

/** Top of an inner page: navy band with the page's only h1. */
export function PageHero({ eyebrow, title, intro, children }: PageHeroProps) {
  return (
    <div className="bg-navy py-16 text-white lg:py-20">
      <Container className="flex flex-col gap-4">
        <p className="text-sm font-semibold uppercase tracking-wide text-cyan">{eyebrow}</p>
        <h1 className="max-w-4xl text-4xl font-bold tracking-tight text-balance sm:text-5xl">{title}</h1>
        {intro ? <p className="max-w-3xl text-lg text-pretty text-gray-light">{intro}</p> : null}
        {children}
      </Container>
    </div>
  );
}
