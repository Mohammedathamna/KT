import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { LanguageSelector } from "./language-selector";
import { Logo } from "./logo";
import { serviceLinks, solutionLinks } from "./nav-items";

const linkClass = "inline-block py-1 text-sm text-gray-light underline-offset-4 hover:text-white hover:underline";

/**
 * Site footer (homepage specification section 14).
 * No contact details or social links yet: they are published only once real ones exist.
 */
export async function Footer() {
  const t = await getTranslations("footer");
  const nav = await getTranslations("nav");
  const services = await getTranslations("services");
  const solutions = await getTranslations("solutions");
  const common = await getTranslations("common");

  const columns = [
    {
      heading: t("servicesHeading"),
      links: serviceLinks.map((link) => ({ href: link.href, label: services(link.key) })),
    },
    {
      heading: t("solutionsHeading"),
      links: solutionLinks.map((link) => ({ href: link.href, label: solutions(link.key) })),
    },
    {
      heading: t("companyHeading"),
      links: [
        { href: "/about", label: nav("about") },
        { href: "/work", label: nav("work") },
        { href: "/insights", label: nav("insights") },
        { href: "/contact", label: nav("contact") },
      ],
    },
    {
      heading: t("legalHeading"),
      links: [
        { href: "/privacy", label: t("privacy") },
        { href: "/terms", label: t("terms") },
        { href: "/scanner", label: t("scanner") },
      ],
    },
  ];

  return (
    <footer aria-label={t("label")} className="bg-navy text-gray-light">
      <Container className="flex flex-col gap-10 py-12">
        <div className="grid gap-10 lg:grid-cols-[1.5fr_repeat(4,1fr)]">
          <div className="flex flex-col gap-2">
            <Logo label={common("homeLink")} tone="dark" />
            <p className="text-sm text-cyan">{common("tagline")}</p>
          </div>
          {columns.map((column) => (
            <div key={column.heading} className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-white">{column.heading}</h2>
              <ul className="flex flex-col gap-1">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className={linkClass}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="flex flex-col-reverse items-start justify-between gap-4 border-t border-slate pt-6 sm:flex-row sm:items-center">
          <p className="text-sm">{t("copyright", { year: new Date().getFullYear() })}</p>
          <LanguageSelector tone="dark" />
        </div>
      </Container>
    </footer>
  );
}
