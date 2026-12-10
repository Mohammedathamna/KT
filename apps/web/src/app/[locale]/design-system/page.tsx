import { colors, type ColorName } from "@keep-track/design-tokens";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ArrowForwardIcon, Button, ButtonLink, Card, Container, GlobeIcon, Input } from "@/components/ui";
import { resolveRouteLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { getServerEnv } from "@/lib/env";

interface PageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  if (!locale) return {};
  const t = await getTranslations({ locale, namespace: "designSystem" });
  return { title: t("title") };
}

/** Swatches with the text color each background is approved for (packages/design-tokens). */
const swatches: { name: ColorName; label: string; text: string }[] = [
  { name: "navy", label: "Deep Navy", text: "text-white" },
  { name: "blue", label: "Electric Blue", text: "text-white" },
  { name: "cyan", label: "Cyan", text: "text-navy" },
  { name: "grayLight", label: "Soft Gray", text: "text-navy" },
  { name: "slate", label: "Slate", text: "text-white" },
  { name: "error", label: "Error", text: "text-white" },
];

const swatchBackground: Record<ColorName, string> = {
  navy: "bg-navy",
  blue: "bg-blue",
  cyan: "bg-cyan",
  grayLight: "bg-gray-light",
  slate: "bg-slate",
  white: "bg-white",
  error: "bg-error",
};

function Section({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-6 border-t border-gray-light py-10">
      <div className="flex flex-col gap-2">
        <h2 className="text-2xl font-bold">{title}</h2>
        {intro ? <p className="max-w-prose text-slate">{intro}</p> : null}
      </div>
      {children}
    </section>
  );
}

/**
 * Internal component preview (milestone M1). Available in local and staging only:
 * it is rendered per request so the environment check happens at runtime, not at build.
 */
export default async function DesignSystemPage({ params }: PageProps) {
  await connection();
  if (getServerEnv().APP_ENV === "production") notFound();

  await resolveRouteLocale(params);
  const t = await getTranslations("designSystem");

  return (
    <Container className="py-12">
      <div className="flex flex-col gap-3 pb-6">
        <h1 className="text-4xl font-bold">{t("title")}</h1>
        <p className="max-w-prose text-lg text-slate">{t("intro")}</p>
      </div>

      <Section title={t("colorsHeading")} intro={t("colorsIntro")}>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {swatches.map((swatch) => (
            <li
              key={swatch.name}
              className={`flex h-28 flex-col justify-end rounded-xl border border-gray-light p-3 ${swatchBackground[swatch.name]} ${swatch.text}`}
            >
              <span lang="en" dir="ltr" className="text-sm font-semibold">
                {swatch.label}
              </span>
              <span lang="en" dir="ltr" className="font-mono text-sm">
                {colors[swatch.name]}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t("typographyHeading")} intro={t("typographyIntro")}>
        <div className="flex flex-col gap-3">
          <p className="text-4xl font-bold">{t("headingSample")}</p>
          <p className="text-xl font-medium">{t("headingSample")}</p>
          <p className="max-w-prose text-base">{t("bodySample")}</p>
        </div>
      </Section>

      <Section title={t("buttonsHeading")}>
        <div className="flex flex-wrap items-center gap-3">
          <ButtonLink href="/assessment" size="lg">
            {t("primaryButton")}
          </ButtonLink>
          <ButtonLink href="/services" variant="secondary" size="lg">
            {t("secondaryButton")}
          </ButtonLink>
          <ButtonLink href="/services" variant="ghost">
            {t("ghostButton")}
            <ArrowForwardIcon />
          </ButtonLink>
          <Button disabled>{t("disabledButton")}</Button>
        </div>
        <div className="flex flex-col gap-4 rounded-xl bg-navy p-6">
          <h3 className="text-lg font-semibold text-white">{t("onDarkHeading")}</h3>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/assessment">{t("primaryButton")}</ButtonLink>
            <ButtonLink href="/services" variant="onDark">
              {t("secondaryButton")}
            </ButtonLink>
          </div>
        </div>
      </Section>

      <Section title={t("formsHeading")}>
        <form className="grid max-w-xl gap-6" noValidate>
          <Input label={t("urlLabel")} hint={t("urlHint")} type="url" name="url" inputMode="url" dir="ltr" autoComplete="url" />
          <Input
            label={t("emailLabel")}
            error={t("emailError")}
            type="email"
            name="email"
            dir="ltr"
            autoComplete="email"
            defaultValue="name@"
          />
        </form>
      </Section>

      <Section title={t("cardsHeading")}>
        <div className="grid gap-6 md:grid-cols-3">
          {[1, 2, 3].map((index) => (
            <Card key={index}>
              <h3 className="text-lg font-semibold">{t("cardTitle")}</h3>
              <p className="text-slate">{t("cardBody")}</p>
              <Link href="/services/website-modernization" className="mt-auto inline-flex items-center gap-2 font-medium text-blue hover:underline">
                {t("cardLink")}
                <ArrowForwardIcon className="size-4" />
              </Link>
            </Card>
          ))}
        </div>
      </Section>

      <Section title={t("directionHeading")} intro={t("directionIntro")}>
        <div className="flex items-center gap-6 text-navy">
          <span className="inline-flex items-center gap-2 rounded-lg bg-gray-light px-4 py-3">
            <ArrowForwardIcon />
            <span className="font-mono text-sm" lang="en" dir="ltr">
              ArrowForwardIcon
            </span>
          </span>
          <span className="inline-flex items-center gap-2 rounded-lg bg-gray-light px-4 py-3">
            <GlobeIcon />
            <span className="font-mono text-sm" lang="en" dir="ltr">
              GlobeIcon
            </span>
          </span>
        </div>
      </Section>
    </Container>
  );
}
