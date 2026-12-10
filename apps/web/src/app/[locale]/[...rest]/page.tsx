import { notFound } from "next/navigation";

/** Any unknown path under /en or /ar shows the localized 404 page. */
export default function CatchAllPage() {
  notFound();
}
