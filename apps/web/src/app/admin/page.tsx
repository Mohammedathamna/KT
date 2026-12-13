import { redirect } from "next/navigation";
import { requireAdminPage } from "@/modules/identity";

/** The admin starts on the leads list (the only area in milestone M3). */
export default async function AdminHomePage() {
  await requireAdminPage("crm.read");
  redirect("/admin/leads");
}
