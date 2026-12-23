/** POST: staff confirm that the member's number is theirs. */
import { z } from "zod";
import { confirmPhone } from "@/crm/members/phone-check";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return adminRoute(request, "cashier", async (admin) => {
    const id = z.uuid().safeParse((await ctx.params).id);
    if (!id.success) return json({ error: "No such member." }, 404);
    const result = await confirmPhone(db(), admin, id.data);
    return result === "not_found" ? json({ error: "No such member." }, 404) : json({ ok: true });
  });
}
