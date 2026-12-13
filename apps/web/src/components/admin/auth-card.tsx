import type { ReactNode } from "react";
import { Monogram } from "@/components/layout";

/** Centered card for the sign-in and two-factor pages. */
export function AuthCard({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <main id="main" className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="flex w-full max-w-md flex-col gap-6 rounded-2xl border border-gray-light bg-white p-6 shadow-sm sm:p-8">
        <Monogram className="h-10 w-auto" />
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold">{title}</h1>
          {intro ? <p className="text-slate">{intro}</p> : null}
        </div>
        {children}
      </div>
    </main>
  );
}
