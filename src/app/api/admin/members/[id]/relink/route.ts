/** POST { customerId }: an owner sets or clears the member's Runchise customer. */
import { z } from "zod";
import { relinkMember } from "@/crm/members/relink";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

const Body = z.object({ customerId: z.number().int().positive().nullable() });

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return adminRoute(request, "owner", async (admin, raw) => {
    const id = z.uuid().safeParse((await ctx.params).id);
    const body = Body.safeParse(raw);
    if (!id.success || !body.success) return json({ error: "Enter the customer id as a number." }, 400);
    const result = await relinkMember(db(), admin, id.data, body.data.customerId);
    if (result === "taken") return json({ error: "Another member already has that Runchise customer." }, 409);
    return result === "done" ? json({ ok: true }) : json({ error: "No such member." }, 404);
  });
}
