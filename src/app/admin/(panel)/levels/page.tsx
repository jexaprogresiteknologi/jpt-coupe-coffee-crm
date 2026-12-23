import { PageHeader } from "@/components/admin/ui";
import { memberRows, summarise } from "@/crm/admin/members";
import { getTiers } from "@/crm/tiers/store";
import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";
import { LevelsForm } from "./LevelsForm";

export const metadata = { title: "Levels" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

export default async function AdminLevelsPage() {
  const admin = await requireAdmin("owner");
  const [tiers, rows] = await Promise.all([getTiers(db(), admin.orgId), memberRows(db(), admin.orgId)]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Levels"
        description="A member's level follows what they spent in the last 12 months. Changes apply at once, to everyone."
      />
      <LevelsForm tiers={tiers} counts={summarise(rows, tiers).counts} />
    </div>
  );
}
