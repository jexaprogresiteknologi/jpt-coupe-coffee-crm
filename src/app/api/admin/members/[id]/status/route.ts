/** POST { status: "active" | "blocked" }: owners block or unblock a member. */
import { z } from "zod";
import { setMemberStatus } from "@/crm/admin/members";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

const Body = z.object({ status: z.enum(["active", "blocked"]) });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(request, "owner", async (admin, raw) => {
    const id = z.uuid().safeParse((await params).id);
    const body = Body.safeParse(raw);
    if (!id.success) return json({ error: "No such member." }, 404);
    if (!body.success) return json({ error: "Unknown status." }, 400);
    await setMemberStatus(db(), admin, id.data, body.data.status);
    return json({ ok: true });
  });
}
