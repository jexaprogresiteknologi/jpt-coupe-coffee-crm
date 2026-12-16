/** POST /api/auth/admin/logout: ends the admin session and clears its cookie. */
import { destroySession, SESSION_POLICY } from "@/crm/auth/sessions";
import { errorText, log } from "@/crm/log";
import { db } from "@/db/client";
import { clearedCookie, json, readCookie, sameOrigin } from "@/lib/http";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Forbidden" }, 403);
  const name = SESSION_POLICY.admin.cookie;
  try {
    await destroySession(db(), readCookie(request, name));
  } catch (err) {
    log.error("admin logout failed", { error: errorText(err) });
  }
  return json({ ok: true }, 200, { "Set-Cookie": clearedCookie(name) });
}
