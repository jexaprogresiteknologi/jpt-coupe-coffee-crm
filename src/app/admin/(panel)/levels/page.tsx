import { getTiers } from "@/crm/tiers/store";
import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";
import { LevelsForm } from "./LevelsForm";

export const metadata = { title: "Levels" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

export default async function AdminLevelsPage() {
  const admin = await requireAdmin("owner");
  const tiers = await getTiers(db(), admin.orgId);
  return (
    <section className="flex flex-col gap-5">
      <div>
        <h1 className="font-serif text-4xl text-ink">Levels</h1>
        <p className="mt-2 text-body">
          A member&apos;s level follows what they spent in the last 12 months. Changes apply at once, to everyone.
        </p>
      </div>
      <LevelsForm tiers={tiers} />
    </section>
  );
}
