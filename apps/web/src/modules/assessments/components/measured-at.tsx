"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const serverTimeZone = () => null;

/**
 * When the measurement was taken, in the visitor's own time zone. Only the browser knows it, so
 * the server renders UTC and says so; without JavaScript that labelled time stays.
 */
export function MeasuredAt({ iso }: { iso: string }) {
  const t = useTranslations("assessmentStatus");
  const format = useFormatter();
  const timeZone = useSyncExternalStore(subscribe, browserTimeZone, serverTimeZone);
  const date = new Date(iso);
  const text = timeZone
    ? format.dateTime(date, { dateStyle: "long", timeStyle: "short", timeZone })
    : format.dateTime(date, { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC", timeZoneName: "short" });

  return (
    <p className="text-sm text-slate">
      {/* Node and the browser may space or punctuate the same UTC date differently. */}
      <time dateTime={iso} suppressHydrationWarning>
        {t("scored.measuredAt", { date: text })}
      </time>
    </p>
  );
}
