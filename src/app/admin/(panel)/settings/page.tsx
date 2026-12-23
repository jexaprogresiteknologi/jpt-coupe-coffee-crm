import { PageHeader } from "@/components/admin/ui";
import { getSettings } from "@/crm/settings";
import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";
import { SettingsForm } from "./SettingsForm";

export const metadata = { title: "Settings" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

export default async function SettingsPage() {
  const admin = await requireAdmin("owner");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description="Changes apply from now on. Stamps already given stay as they are." />
      <SettingsForm settings={await getSettings(db(), admin.orgId)} />
    </div>
  );
}
