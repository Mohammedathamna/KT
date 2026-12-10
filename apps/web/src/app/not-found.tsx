import Link from "next/link";

/** Fallback 404 for paths outside /en and /ar (rare: the proxy adds a locale to most paths). */
export default function GlobalNotFound() {
  return (
    <html lang="en" dir="ltr">
      <body className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white p-6 text-center text-navy">
        <h1 className="text-2xl font-bold">Page not found</h1>
        <Link href="/en" className="font-medium text-blue underline underline-offset-4">
          Back to the homepage
        </Link>
      </body>
    </html>
  );
}
