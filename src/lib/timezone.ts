import "server-only";
import { db } from "@/db/client";

/** The outlet's timezone setting, for dates on screen. */
export async function outletTimezone(orgId: string): Promise<string> {
  const [row] = await db()`select timezone from settings where org_id = ${orgId}`;
  return row?.timezone ?? "Asia/Makassar";
}
