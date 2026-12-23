/** POST { note? }: staff mark a problem as dealt with. */
import { z } from "zod";
import { resolveProblem } from "@/crm/problems";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

const Body = z.object({ note: z.string().trim().max(200).optional() });

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return adminRoute(request, "staff", async (admin, raw) => {
    const id = z.uuid().safeParse((await ctx.params).id);
    const body = Body.safeParse(raw);
    if (!id.success || !body.success) return json({ error: "Please reload the page and try again." }, 400);
    const done = await resolveProblem(db(), admin, id.data, body.data.note || null);
    return done ? json({ ok: true }) : json({ error: "Someone already dealt with this." }, 409);
  });
}
