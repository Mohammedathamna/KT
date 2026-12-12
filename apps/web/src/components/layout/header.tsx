import { getTranslations } from "next-intl/server";
import { ButtonLink, Container } from "@/components/ui";
import { LanguageSelector } from "./language-selector";
import { Logo } from "./logo";
import { MobileMenu } from "./mobile-menu";
import { assessmentHref, mainNav } from "./nav-items";
import { NavLink } from "./nav-link";

/** Site header (UX specification section 8; homepage specification section 3: 76–84px tall). */
export async function Header() {
  const t = await getTranslations("nav");
  const common = await getTranslations("common");

  return (
    <header className="border-b border-gray-light bg-white">
      <Container className="flex h-20 items-center justify-between gap-4">
        <Logo label={common("homeLink")} />
        <nav aria-label={t("label")} className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {mainNav.map((item) => (
              <li key={item.key}>
                <NavLink href={item.href}>{t(item.key)}</NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          {/* Wrapped: cn() does not resolve conflicts, so "hidden" passed in would compete with the
              selector's own "inline-flex". On small screens the selector is in the mobile menu. */}
          <div className="hidden lg:block">
            <LanguageSelector />
          </div>
          <ButtonLink href={assessmentHref}>{t("getStarted")}</ButtonLink>
          <MobileMenu />
        </div>
      </Container>
    </header>
  );
}
