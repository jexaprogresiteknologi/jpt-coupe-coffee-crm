/** POST: an owner downloads everything held about a member. */
import { z } from "zod";
import { exportMember } from "@/crm/members/export";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return adminRoute(request, "owner", async (admin) => {
    const id = z.uuid().safeParse((await ctx.params).id);
    const data = id.success ? await exportMember(db(), admin, id.data) : null;
    return data ? json({ export: data }) : json({ error: "No such member." }, 404);
  });
}
