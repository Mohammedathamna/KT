import { getFormatter, getTranslations } from "next-intl/server";
import { Monogram } from "@/components/layout";
import type { Currency } from "../constants";
import { amountMajor, readScope } from "../proposal-rules";

/**
 * A proposal as the customer reads it, in the proposal's own language and direction
 * (decision 0015). The team prints it to PDF from the admin. Only stored data is shown:
 * no invented contact details or terms.
 */
export interface ProposalDocumentData {
  title: string;
  locale: "en" | "ar";
  scope: unknown;
  amountMinor: number;
  currency: Currency;
  validUntil: Date;
  sentAt: Date | null;
  createdAt: Date;
  preparedFor: string | null;
}

export async function ProposalDocument({ proposal }: { proposal: ProposalDocumentData }) {
  const { locale } = proposal;
  const t = await getTranslations({ locale, namespace: "proposalDocument" });
  const format = await getFormatter({ locale });
  const scope = readScope(proposal.scope);
  const date = (value: Date) => format.dateTime(value, { dateStyle: "long", timeZone: "UTC" });

  return (
    <article lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className="flex flex-col gap-6 rounded-xl bg-white p-8 text-navy print:p-0" aria-labelledby="proposal-document-title">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-light pb-4">
        <div className="flex items-center gap-2 font-bold">
          <Monogram className="h-8 w-auto" />
          <span>Keep Track</span>
        </div>
        <p className="text-sm font-semibold tracking-wide text-slate uppercase">{t("label")}</p>
      </header>

      <div className="flex flex-col gap-2">
        <h2 id="proposal-document-title" className="text-3xl font-bold">
          {proposal.title}
        </h2>
        <dl className="grid gap-1 text-sm sm:grid-cols-[10rem_1fr]">
          {proposal.preparedFor ? (
            <>
              <dt className="text-slate">{t("preparedFor")}</dt>
              <dd>{proposal.preparedFor}</dd>
            </>
          ) : null}
          <dt className="text-slate">{t("date")}</dt>
          <dd>{date(proposal.sentAt ?? proposal.createdAt)}</dd>
          <dt className="text-slate">{t("validUntil")}</dt>
          <dd>{date(proposal.validUntil)}</dd>
        </dl>
      </div>

      <section className="flex flex-col gap-2" aria-labelledby="proposal-summary">
        <h3 id="proposal-summary" className="text-xl font-bold">
          {t("summary")}
        </h3>
        {scope.summary.split(/\n{2,}/).map((paragraph, index) => (
          <p key={index} className="whitespace-pre-line">
            {paragraph}
          </p>
        ))}
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="proposal-scope">
        <h3 id="proposal-scope" className="text-xl font-bold">
          {t("scope")}
        </h3>
        <ul className="list-disc ps-6">
          {scope.items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-1 rounded-lg bg-gray-light p-4 print:border print:border-gray-light" aria-labelledby="proposal-total">
        <h3 id="proposal-total" className="text-sm font-semibold text-slate">
          {t("total")}
        </h3>
        <p className="text-2xl font-bold tabular-nums">
          {format.number(amountMajor(proposal.amountMinor, proposal.currency), { style: "currency", currency: proposal.currency })}
        </p>
      </section>

      {scope.notes ? (
        <section className="flex flex-col gap-2" aria-labelledby="proposal-notes">
          <h3 id="proposal-notes" className="text-xl font-bold">
            {t("notes")}
          </h3>
          <p className="whitespace-pre-line">{scope.notes}</p>
        </section>
      ) : null}

      <footer className="border-t border-gray-light pt-4 text-sm text-slate">{t("footer", { date: date(proposal.validUntil) })}</footer>
    </article>
  );
}
