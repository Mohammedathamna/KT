"use client";

import { useLocale, useTranslations } from "next-intl";
import { GlobeIcon } from "@/components/ui";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { cn } from "@/lib/cn";

/**
 * Switches to the other language on the same page. With two languages a single link is
 * simpler and more accessible than a menu. The choice is remembered (NEXT_LOCALE cookie).
 */
export function LanguageSelector({ tone = "light", className }: { tone?: "light" | "dark"; className?: string }) {
  const locale = useLocale();
  const pathname = usePathname();
  const t = useTranslations("language");
  const target = routing.locales.find((candidate) => candidate !== locale) ?? routing.defaultLocale;

  return (
    <Link
      href={pathname}
      locale={target}
      hrefLang={target}
      className={cn(
        "inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium",
        tone === "dark" ? "text-gray-light hover:text-white" : "text-navy hover:bg-gray-light",
        className,
      )}
    >
      <GlobeIcon />
      <span className="sr-only">{t("label")}: </span>
      <span lang={target}>{t(target)}</span>
    </Link>
  );
}
