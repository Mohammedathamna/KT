import type { ReactNode } from "react";
import "./globals.css";

/**
 * The real root layout, with <html lang dir>, is app/[locale]/layout.tsx.
 * This one only passes children through so API routes and the global 404 work.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
