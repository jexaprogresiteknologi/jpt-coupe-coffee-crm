/** Member sign-in by email code: the steps behind /api/auth/*. */
import type { Db } from "@/db/client";
import { findActiveMemberByEmail } from "../members";
import { checkLoginCode, issueLoginCode } from "./codes";
import { allow, rateKey } from "./rate-limit";
import { createSession } from "./sessions";

/**
 * Limits for sign-in endpoints, per 10 minutes. The per-IP numbers are generous because everyone on
 * the cafe's wifi shares one address; the per-email numbers stop one mailbox being flooded or guessed.
 */
export const LIMITS = {
  requestPerEmail: 5,
  requestPerIp: 30,
  verifyPerEmail: 10,
  verifyPerIp: 60,
  windowSeconds: 600,
} as const;

/** `scope` keeps member and admin sign-in counters apart. */
export async function withinRequestLimits(
  db: Db,
  orgId: string,
  ip: string,
  email: string,
  scope = "member",
): Promise<boolean> {
  const window = LIMITS.windowSeconds;
  // Both are always counted, so the answer never depends on which one tripped first.
  const [byIp, byEmail] = await Promise.all([
    allow(db, { orgId, key: rateKey(`${scope}-login-request:ip`, ip), limit: LIMITS.requestPerIp, windowSeconds: window }),
    allow(db, { orgId, key: rateKey(`${scope}-login-request:email`, email), limit: LIMITS.requestPerEmail, windowSeconds: window }),
  ]);
  return byIp && byEmail;
}

export async function withinVerifyLimits(
  db: Db,
  orgId: string,
  ip: string,
  email: string,
  scope = "member",
): Promise<boolean> {
  const window = LIMITS.windowSeconds;
  const [byIp, byEmail] = await Promise.all([
    allow(db, { orgId, key: rateKey(`${scope}-login-verify:ip`, ip), limit: LIMITS.verifyPerIp, windowSeconds: window }),
    allow(db, { orgId, key: rateKey(`${scope}-login-verify:email`, email), limit: LIMITS.verifyPerEmail, windowSeconds: window }),
  ]);
  return byIp && byEmail;
}

/**
 * Creates a code for an active member and returns it for sending. Returns null for any other email,
 * and writes nothing, so the caller can answer both cases the same way.
 */
export async function requestMemberCode(db: Db, input: { orgId: string; email: string }): Promise<string | null> {
  const member = await findActiveMemberByEmail(db, input.orgId, input.email);
  if (!member) return null;
  return issueLoginCode(db, { orgId: input.orgId, email: input.email, purpose: "member" });
}

/** Checks the code and opens a session. Null when the code is wrong, expired, used up or not a member's. */
export async function verifyMemberCode(
  db: Db,
  input: { orgId: string; email: string; code: string; userAgent?: string | null },
): Promise<{ memberId: string; token: string; maxAgeSeconds: number } | null> {
  const ok = await checkLoginCode(db, { orgId: input.orgId, email: input.email, purpose: "member", code: input.code });
  if (!ok) return null;
  const member = await findActiveMemberByEmail(db, input.orgId, input.email);
  if (!member) return null;
  const session = await createSession(db, {
    orgId: input.orgId,
    subjectType: "member",
    subjectId: member.id,
    userAgent: input.userAgent,
  });
  return { memberId: member.id, ...session };
}
