/** POST { role?, active? }: an owner changes or switches off an admin account. */
import { z } from "zod";
import { updateAdmin } from "@/crm/admin/users";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

const Body = z.object({ role: z.enum(["owner", "staff", "cashier"]).optional(), active: z.boolean().optional() });

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return adminRoute(request, "owner", async (admin, raw) => {
    const id = z.uuid().safeParse((await ctx.params).id);
    const body = Body.safeParse(raw);
    if (!id.success || !body.success) return json({ error: "Please check the form." }, 400);
    const result = await updateAdmin(db(), admin, id.data, body.data);
    if (result === "not_found") return json({ error: "No such account." }, 404);
    if (result === "last_owner") return json({ error: "There must be at least one active owner." }, 409);
    return json({ ok: true });
  });
}
