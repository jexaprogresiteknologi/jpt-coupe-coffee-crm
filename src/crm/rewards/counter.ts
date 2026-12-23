/**
 * What the counter needs to know about one member. A cashier sees the full phone number only while
 * it still has to be confirmed.
 */
import type { Queryable } from "@/db/client";
import { balance } from "../ledger";
import { phoneCheckCode } from "../members/phone-check";
import { normalizePhone } from "../members/phone";
import type { TierId } from "../tiers";
import { memberBenefits, type BenefitState } from "./benefits";
import { cardSize } from "./catalog";
import { liveCode } from "./codes";

export type CounterMember = {
  id: string;
  memberNo: number;
  name: string;
  blocked: boolean;
  confirmed: boolean;
  /** Full while unconfirmed, otherwise the last four digits. */
  phone: string;
  /** The code the member sends by WhatsApp; only while unconfirmed. */
  checkCode: string | null;
  tier: TierId;
  stamps: number;
  cardSize: number;
  benefits: BenefitState[];
  code: { code: string; rewardName: string; stampCost: number; inPos: boolean } | null;
};

/** By member number ("12" or "#12") or phone number. */
export async function findMember(db: Queryable, orgId: string, query: string): Promise<string | null> {
  const text = query.trim();
  const no = /^#?(\d{1,6})$/.exec(text)?.[1];
  const phone = no ? null : normalizePhone(text);
  if (!no && !phone) return null;
  const [row] = await db`
    select id from members where org_id = ${orgId} and status <> 'deleted'
      and ${no ? db`member_no = ${Number(no)}` : db`phone_e164 = ${phone}`}`;
  return row?.id ?? null;
}

export async function counterMember(db: Queryable, orgId: string, memberId: string, now = new Date()): Promise<CounterMember | null> {
  const [m] = await db`
    select member_no, name, status, phone_e164, phone_verified_at from members
    where org_id = ${orgId} and id = ${memberId} and status <> 'deleted'`;
  if (!m) return null;
  const who = { orgId, memberId };
  const confirmed = Boolean(m.phone_verified_at);
  const [{ tier, benefits }, stamps, size, code] = await Promise.all([
    memberBenefits(db, who, now),
    balance(db, who),
    cardSize(db, orgId),
    liveCode(db, who),
  ]);
  return {
    id: memberId,
    memberNo: m.member_no,
    name: m.name,
    blocked: m.status === "blocked",
    confirmed,
    phone: confirmed ? `…${m.phone_e164.slice(-4)}` : m.phone_e164,
    checkCode: confirmed ? null : phoneCheckCode(memberId, m.phone_e164),
    tier,
    stamps,
    cardSize: size,
    benefits,
    code:
      code && code.expiresAt > now
        ? { code: code.code, rewardName: code.rewardName, stampCost: code.stampCost, inPos: code.method === "runchise_promo" }
        : null,
  };
}
