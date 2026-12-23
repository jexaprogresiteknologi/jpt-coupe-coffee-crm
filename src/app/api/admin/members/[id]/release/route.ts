/** POST: an owner removes an unconfirmed account so the number's real owner can join. */
import { z } from "zod";
import { deleteMember } from "@/crm/members/delete";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return adminRoute(request, "owner", async (admin) => {
    const id = z.uuid().safeParse((await ctx.params).id);
    if (!id.success || !(await deleteMember(db(), admin, id.data, "wrong_number"))) {
      return json({ error: "That account can't be removed this way." }, 409);
    }
    return json({ ok: true });
  });
}
