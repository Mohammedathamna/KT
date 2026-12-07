import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

// The bilingual shell (/en, /ar, lang and dir per locale) is built in milestone M1.

export const metadata: Metadata = {
  title: "Keep Track",
  description: "Discover. Modernize. Optimize.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" dir="ltr">
      <body className="bg-gray-light font-en text-navy antialiased">{children}</body>
    </html>
  );
}
