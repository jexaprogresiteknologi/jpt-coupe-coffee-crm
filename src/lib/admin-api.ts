import "server-only";
import { authenticateAdmin, hasRole } from "@/crm/admin/guard";
import type { AdminIdentity } from "@/crm/admin/audit";
import { SESSION_POLICY } from "@/crm/auth/sessions";
import { errorText, log } from "@/crm/log";
import { db } from "@/db/client";
import { json, readCookie, sameOrigin } from "./http";

/**
 * Wraps an admin write route. The proxy does not cover /api, so this is the check: same origin, an
 * admin session, and the role. Then the handler runs.
 */
export async function adminRoute(
  request: Request,
  required: "owner" | "staff",
  handler: (admin: AdminIdentity, body: unknown) => Promise<Response>,
): Promise<Response> {
  if (!sameOrigin(request)) return json({ error: "Forbidden" }, 403);
  try {
    const admin = await authenticateAdmin(db(), readCookie(request, SESSION_POLICY.admin.cookie));
    if (!admin) return json({ error: "Please sign in again." }, 401);
    if (!hasRole(admin, required)) return json({ error: "Only an owner can do that." }, 403);
    return await handler(admin, await request.json().catch(() => null));
  } catch (err) {
    log.error("admin write failed", { error: errorText(err) });
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
