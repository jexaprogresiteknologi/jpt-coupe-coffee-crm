import "server-only";
import { SESSION_POLICY } from "@/crm/auth/sessions";
import { errorText, log } from "@/crm/log";
import { authenticateMember, type MemberIdentity } from "@/crm/members";
import { db } from "@/db/client";
import { json, readCookie, sameOrigin } from "./http";

/** Wraps a member write route: same origin and a member session. The proxy does not cover /api. */
export async function memberRoute(request: Request, handler: (member: MemberIdentity, body: unknown) => Promise<Response>) {
  if (!sameOrigin(request)) return json({ error: "Forbidden" }, 403);
  try {
    const member = await authenticateMember(db(), readCookie(request, SESSION_POLICY.member.cookie));
    if (!member) return json({ error: "Please sign in again." }, 401);
    return await handler(member, await request.json().catch(() => null));
  } catch (err) {
    log.error("member write failed", { error: errorText(err) });
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
