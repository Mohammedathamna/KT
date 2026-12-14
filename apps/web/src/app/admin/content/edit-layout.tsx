import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowBackIcon } from "@/components/ui";

/** Frame of the content edit pages: back link, title and the form. */
export function ContentEditFrame({ back, title, note, children }: { back: string; title: string; note?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/content" className="inline-flex min-h-11 w-fit items-center gap-2 font-medium text-blue underline-offset-4 hover:underline">
        <ArrowBackIcon />
        {back}
      </Link>
      <h1 className="text-3xl font-bold">{title}</h1>
      {note ? <p className="text-navy">{note}</p> : null}
      <div className="rounded-xl bg-white p-5">{children}</div>
    </div>
  );
}
