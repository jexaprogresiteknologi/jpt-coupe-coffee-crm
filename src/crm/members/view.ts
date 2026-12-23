/**
 * What a member may see about their own buying. Until their phone number is confirmed, purchases and
 * amounts stay hidden: the number could be someone else's, and so could the purchases.
 */
import type { Queryable } from "@/db/client";
import { purchases, spend, stampEvents, type Purchase, type StampEvent } from "./activity";

export type MemberActivity = {
  /** For working out the level; show the amount only when `confirmed`. */
  spent: number;
  confirmed: boolean;
  purchases: Purchase[];
  stampEvents: StampEvent[];
};

export async function memberActivity(
  db: Queryable,
  who: { orgId: string; memberId: string },
  limit = 50,
): Promise<MemberActivity> {
  const [row] = await db`select phone_verified_at from members where org_id = ${who.orgId} and id = ${who.memberId}`;
  const confirmed = Boolean(row?.phone_verified_at);
  const spent = await spend(db, who);
  if (!confirmed) return { spent, confirmed, purchases: [], stampEvents: [] };
  return { spent, confirmed, purchases: await purchases(db, who, limit), stampEvents: await stampEvents(db, who, limit) };
}
