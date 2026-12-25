"use client";

import { useFormatter } from "next-intl";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const serverTimeZone = () => null;

/**
 * A moment in the reader's own time zone. Only the browser knows it, so the server renders UTC
 * and labels a time as UTC; without JavaScript that text stays.
 * Only for moments: calendar dates without a time (a due date) are the same day everywhere and
 * must be formatted in UTC instead.
 */
export function LocalTime({ iso, length = "medium", dateOnly = false }: { iso: string; length?: "medium" | "long"; dateOnly?: boolean }) {
  const format = useFormatter();
  const timeZone = useSyncExternalStore(subscribe, browserTimeZone, serverTimeZone);
  const date = new Date(iso);

  let text: string;
  if (dateOnly) {
    text = format.dateTime(date, { dateStyle: length, timeZone: timeZone ?? "UTC" });
  } else if (timeZone) {
    text = format.dateTime(date, { dateStyle: length, timeStyle: "short", timeZone });
  } else {
    text = format.dateTime(date, {
      day: "numeric",
      month: length === "long" ? "long" : "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "UTC",
      timeZoneName: "short",
    });
  }

  // Node and the browser may space or punctuate the same UTC date differently.
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {text}
    </time>
  );
}
