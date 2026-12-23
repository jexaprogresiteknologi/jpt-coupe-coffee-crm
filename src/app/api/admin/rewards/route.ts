/** POST { id?, name, stampCost, runchisePromoId, active }: owners add or change a reward. */
import { z } from "zod";
import { saveReward } from "@/crm/rewards/catalog";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

const Body = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(80),
  stampCost: z.number().int().min(1).max(1000),
  runchisePromoId: z.number().int().positive().nullable(),
  active: z.boolean(),
});

export async function POST(request: Request) {
  return adminRoute(request, "owner", async (admin, raw) => {
    const body = Body.safeParse(raw);
    if (!body.success) return json({ error: "Give the reward a name and a whole number of stamps (1 to 1000)." }, 400);
    const id = await saveReward(db(), admin, body.data);
    return id ? json({ ok: true, id }) : json({ error: "That reward no longer exists." }, 404);
  });
}
