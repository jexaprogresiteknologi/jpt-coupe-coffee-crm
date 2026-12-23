/** GET ?report=&from=&to= : an owner downloads one report as CSV. Reads only. */
import { authenticateAdmin, hasRole } from "@/crm/admin/guard";
import { buildReports, parseRange, toCsv } from "@/crm/admin/period-reports";
import { SESSION_POLICY } from "@/crm/auth/sessions";
import { errorText, log } from "@/crm/log";
import { localDate } from "@/crm/sync/sales";
import { db } from "@/db/client";
import { json, readCookie } from "@/lib/http";

export async function GET(request: Request) {
  // Read before anything else: it tells Next this answer belongs to one visitor and isn't built ahead.
  const token = readCookie(request, SESSION_POLICY.admin.cookie);
  try {
    const admin = await authenticateAdmin(db(), token);
    if (!admin) return json({ error: "Please sign in again." }, 401);
    if (!hasRole(admin, "owner")) return json({ error: "Your account can't do that." }, 403);
    const query = new URL(request.url).searchParams;
    const [settings] = await db()`select timezone from settings where org_id = ${admin.orgId}`;
    const today = localDate(new Date(), settings?.timezone ?? "Asia/Makassar");
    const range = parseRange(query.get("from"), query.get("to"), today);
    const report = (await buildReports(db(), admin.orgId, range, today)).find((r) => r.id === query.get("report"));
    if (!report) return json({ error: "No such report." }, 404);
    return new Response(toCsv(report), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${report.id}-${range.from}-${range.to}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    log.error("report download failed", { error: errorText(err) });
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
