/** POST { archive? }: an owner deletes a member who asked for it, optionally in Runchise too. */
import { z } from "zod";
import { deleteAndArchive } from "@/crm/members/archive";
import { deleteMember } from "@/crm/members/delete";
import { connectRunchise } from "@/crm/runchise";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

const Body = z.object({ archive: z.boolean().default(false) });

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return adminRoute(request, "owner", async (admin, raw) => {
    const id = z.uuid().safeParse((await ctx.params).id);
    const body = Body.safeParse(raw ?? {});
    if (!id.success || !body.success) return json({ error: "No such member." }, 404);
    const done = body.data.archive
      ? await deleteAndArchive(db(), admin, id.data, await connectRunchise(db(), admin.orgId))
      : await deleteMember(db(), admin, id.data, "request");
    return done ? json({ ok: true }) : json({ error: "No such member." }, 404);
  });
}
