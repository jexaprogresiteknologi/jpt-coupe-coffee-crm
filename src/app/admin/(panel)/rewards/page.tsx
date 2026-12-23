import { PageHeader } from "@/components/admin/ui";
import { listRewards } from "@/crm/rewards/catalog";
import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";
import { RewardsManager } from "./RewardsManager";

export const metadata = { title: "Rewards" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

export default async function AdminRewardsPage() {
  const admin = await requireAdmin("owner");
  const rewards = await listRewards(db(), admin.orgId);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Rewards"
        description="What members can swap stamps for. The stamp card is sized by the cheapest reward that is on."
      />
      <RewardsManager rewards={rewards} />
    </div>
  );
}
