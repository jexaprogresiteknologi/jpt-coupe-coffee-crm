/** POST { tiers }: owners set each level's threshold and benefits. */
import { z } from "zod";
import { performAdminAction } from "@/crm/admin/audit";
import { Tiers } from "@/crm/tiers";
import { getTiers, saveTiers } from "@/crm/tiers/store";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

const Body = z.object({ tiers: Tiers });

export async function POST(request: Request) {
  return adminRoute(request, "owner", async (admin, raw) => {
    const body = Body.safeParse(raw);
    if (!body.success) {
      const issue = body.error.issues.find((i) => i.code === "custom");
      return json({ error: issue?.message ?? "Check the amounts, and keep each benefit under 120 characters (8 at most)." }, 400);
    }
    const before = await getTiers(db(), admin.orgId);
    await performAdminAction(db(), admin, { action: "levels.update", before, after: body.data.tiers }, (tx) =>
      saveTiers(tx, admin.orgId, body.data.tiers),
    );
    return json({ ok: true });
  });
}
