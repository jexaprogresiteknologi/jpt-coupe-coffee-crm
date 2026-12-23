/** POST: an owner deletes a member who asked for it. */
import { z } from "zod";
import { deleteMember } from "@/crm/members/delete";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return adminRoute(request, "owner", async (admin) => {
    const id = z.uuid().safeParse((await ctx.params).id);
    const done = id.success && (await deleteMember(db(), admin, id.data, "request"));
    return done ? json({ ok: true }) : json({ error: "No such member." }, 404);
  });
}
