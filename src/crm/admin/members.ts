/** Member management for admins (task A-01). Every change writes an audit row in the same transaction. */
import type { Db, Queryable } from "@/db/client";
import { destroySessionsFor } from "../auth/sessions";
import { adjust, balance } from "../ledger";
import { windowStart } from "../members/activity";
import { standing, type Tier, type TierId } from "../tiers";
import { writeAudit, type AdminIdentity } from "./audit";

export type MemberRow = {
  id: string;
  memberNo: number;
  name: string;
  phone: string;
  status: "active" | "blocked";
  spend: number;
  stamps: number;
  lastPurchase: Date | null;
  /** Completed purchases in the level window. */
  visits: number;
  joinedAt: Date;
};

/** Every member who is not deleted, with spend and stamps. One query; filtering by level is done here
 * in code, which is fine for a café's member count. */
export async function memberRows(db: Queryable, orgId: string, options: { search?: string; now?: Date } = {}): Promise<MemberRow[]> {
  const search = options.search?.trim() ?? "";
  // Wildcards typed by the user are searched for literally.
  const like = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const digits = search.replace(/\D/g, "").replace(/^(62|0)/, "");
  const phoneLike = digits.length >= 4 ? `%${digits}%` : null;
  const number = /^\d{1,6}$/.test(search) ? Number(search) : null;
  const since = windowStart(options.now ?? new Date());
  const rows = await db`
    select m.id, m.member_no, m.name, m.phone_e164, m.status, m.created_at,
      coalesce(s.spend, 0)::bigint as spend, s.last_purchase, coalesce(s.visits, 0)::int as visits,
      coalesce((select sum(delta) from stamp_ledger l where l.org_id = m.org_id and l.member_id = m.id), 0)::int as stamps
    from members m
    left join lateral (
      select sum(greatest(coalesce(total_sales, 0) - total_refund, 0)) filter (where sales_time >= ${since}) as spend,
             max(sales_time) as last_purchase,
             count(*) filter (where sales_time >= ${since}) as visits
      from runchise_sales where member_id = m.id and status = 'ok') s on true
    where m.org_id = ${orgId} and m.status <> 'deleted'
      ${
        search === ""
          ? db``
          : db`and (m.name ilike ${like} or m.email::text ilike ${like}
                    ${phoneLike ? db`or m.phone_e164 like ${phoneLike}` : db``}
                    ${number !== null ? db`or m.member_no = ${number}` : db``})`
      }
    order by m.member_no desc`;
  return rows.map((r) => ({
    id: r.id,
    memberNo: r.member_no,
    name: r.name,
    phone: r.phone_e164,
    status: r.status,
    spend: Number(r.spend),
    stamps: r.stamps,
    lastPurchase: r.last_purchase,
    visits: r.visits,
    joinedAt: r.created_at,
  }));
}

export const LAPSED_DAYS = 60;
export const NEARLY_PERCENT = 80;

export function summarise(rows: MemberRow[], tiers: Tier[], now = new Date()) {
  const active = rows.filter((r) => r.status === "active");
  const counts = Object.fromEntries(tiers.map((t) => [t.id, 0])) as Record<TierId, number>;
  const nearly: (MemberRow & { toNext: number; next: TierId })[] = [];
  for (const member of active) {
    const s = standing(member.spend, tiers);
    counts[s.tier.id]++;
    if (s.next && s.percent >= NEARLY_PERCENT) nearly.push({ ...member, toNext: s.toNext, next: s.next.id });
  }
  const cutoff = now.getTime() - LAPSED_DAYS * 86_400_000;
  return {
    total: active.length,
    joinedThisWeek: active.filter((r) => r.joinedAt.getTime() >= now.getTime() - 7 * 86_400_000).length,
    counts,
    nearly: nearly.sort((a, b) => a.toNext - b.toNext),
    lapsed: active.filter((r) => r.lastPurchase && r.lastPurchase.getTime() < cutoff),
  };
}

export const ADJUST_REASONS = ["missed_scan", "wrong_member", "complaint", "test", "other"] as const;
export type AdjustReason = (typeof ADJUST_REASONS)[number];

export type AdjustResult = "done" | "already_done" | "not_found" | "over_limit" | "below_zero";

class Refused extends Error {
  constructor(readonly result: AdjustResult) {
    super(result);
  }
}

/** Adds or removes stamps. Staff are held to the per-action limit; owners are not. */
export async function adjustStamps(
  db: Db,
  admin: AdminIdentity,
  memberId: string,
  input: { delta: number; reason: AdjustReason; note?: string; adjustmentId: string },
): Promise<AdjustResult> {
  try {
    return await db.begin(async (tx) => {
      const [member] = await tx`
        select id from members where org_id = ${admin.orgId} and id = ${memberId} and status <> 'deleted'`;
      if (!member) return "not_found" as const;
      if (admin.role !== "owner") {
        const [s] = await tx`select staff_adjust_limit from settings where org_id = ${admin.orgId}`;
        if (Math.abs(input.delta) > (s?.staff_adjust_limit ?? 5)) return "over_limit" as const;
      }
      const written = await adjust(tx, {
        orgId: admin.orgId,
        memberId,
        adjustmentId: input.adjustmentId,
        delta: input.delta,
        adminUserId: admin.id,
        reason: input.reason,
        note: input.note,
      });
      if (written.status === "already_done") return "already_done" as const;
      const after = await balance(tx, { orgId: admin.orgId, memberId });
      // Throwing rolls the row back.
      if (after < 0 && input.delta < 0) throw new Refused("below_zero");
      await writeAudit(tx, admin, {
        action: "member.adjust_stamps",
        targetType: "member",
        targetId: memberId,
        before: { stamps: after - input.delta },
        after: { stamps: after, reason: input.reason },
      });
      return "done" as const;
    });
  } catch (err) {
    if (err instanceof Refused) return err.result;
    throw err;
  }
}

/** Blocking signs the member out and stops them signing in or earning. */
export async function setMemberStatus(
  db: Db,
  admin: AdminIdentity,
  memberId: string,
  status: "active" | "blocked",
): Promise<boolean> {
  return db.begin(async (tx) => {
    const changed = await tx`
      update members set status = ${status}
      where org_id = ${admin.orgId} and id = ${memberId} and status <> 'deleted' and status <> ${status}
      returning id`;
    if (changed.length === 0) return false;
    if (status === "blocked") {
      await destroySessionsFor(tx as unknown as Db, "member", memberId);
    }
    await writeAudit(tx, admin, {
      action: status === "blocked" ? "member.block" : "member.unblock",
      targetType: "member",
      targetId: memberId,
      after: { status },
    });
    return true;
  });
}
