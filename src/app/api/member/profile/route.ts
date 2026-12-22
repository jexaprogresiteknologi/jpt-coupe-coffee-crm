/** POST /api/member/profile { name, marketingEmail, marketingWhatsapp }: the signed-in member's own details. */
import { z } from "zod";
import { SESSION_POLICY } from "@/crm/auth/sessions";
import { errorText, log } from "@/crm/log";
import { authenticateMember } from "@/crm/members";
import { updateProfile } from "@/crm/members/profile";
import { db } from "@/db/client";
import { json, readCookie, sameOrigin } from "@/lib/http";

const Body = z.object({
  name: z.string().trim().min(1).max(80),
  marketingEmail: z.boolean(),
  marketingWhatsapp: z.boolean(),
});

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Forbidden" }, 403);
  try {
    const member = await authenticateMember(db(), readCookie(request, SESSION_POLICY.member.cookie));
    if (!member) return json({ error: "Please sign in again." }, 401);
    const body = Body.safeParse(await request.json().catch(() => null));
    if (!body.success) return json({ error: "Please enter your name (up to 80 characters)." }, 400);
    await updateProfile(
      db(),
      { orgId: member.orgId, memberId: member.id },
      { name: body.data.name, marketingEmailOk: body.data.marketingEmail, marketingWaOk: body.data.marketingWhatsapp },
    );
    return json({ ok: true });
  } catch (err) {
    log.error("profile update failed", { error: errorText(err) });
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
