/** POST { query } or { memberId }: a cashier looks a member up. A POST, so phone numbers stay out of URLs. */
import { z } from "zod";
import { counterMember, findMember } from "@/crm/rewards/counter";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

const Body = z.union([z.object({ query: z.string().min(1).max(30) }), z.object({ memberId: z.uuid() })]);

export async function POST(request: Request) {
  return adminRoute(request, "cashier", async (admin, raw) => {
    const body = Body.safeParse(raw);
    if (!body.success) return json({ error: "Type a member number or a phone number." }, 400);
    const id = "memberId" in body.data ? body.data.memberId : await findMember(db(), admin.orgId, body.data.query);
    const member = id ? await counterMember(db(), admin.orgId, id) : null;
    return member ? json({ member }) : json({ error: "No member found. Check the number." }, 404);
  });
}
