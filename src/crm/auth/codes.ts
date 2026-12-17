/**
 * Email one-time codes for sign-in (members now, admins in F-05, phone later).
 * Codes are 6 digits, valid 10 minutes, 5 tries, single use, stored as a keyed hash.
 */
import { randomInt } from "node:crypto";
import type { Db, Queryable } from "@/db/client";
import { normalizeEmail } from "../members";
import { hmac, safeEqual } from "./secret";

export const CODE_MINUTES = 10;
export const MAX_ATTEMPTS = 5;

export type CodePurpose = "member" | "admin" | "phone";

export function generateCode(): string {
  // Development convenience so sign-in works without email. Ignored in production.
  const fixed = process.env.AUTH_DEV_CODE;
  if (process.env.NODE_ENV !== "production" && fixed && /^\d{6}$/.test(fixed)) return fixed;
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

type Target = { orgId: string; email: string; purpose: CodePurpose };

/** Creates a code and returns it for sending. Earlier unused codes for the same target stop working. */
export async function issueLoginCode(db: Db, target: Target): Promise<string> {
  const email = normalizeEmail(target.email);
  const code = generateCode();
  await db.begin(async (tx) => {
    await tx`update login_codes set used_at = now()
             where org_id = ${target.orgId} and email = ${email} and purpose = ${target.purpose} and used_at is null`;
    await tx`insert into login_codes (org_id, email, purpose, code_hash, expires_at)
             values (${target.orgId}, ${email}, ${target.purpose}, ${hmac(target.purpose, email, code)},
                     now() + make_interval(mins => ${CODE_MINUTES}))`;
  });
  return code;
}

/**
 * Checks a submitted code without using it up. Every call counts as a try on the newest open code, so
 * after MAX_ATTEMPTS the code is dead even if the right digits come later. Returns the code's id.
 * Use `consumeLoginCode` to spend it (or `checkLoginCode` to do both).
 */
export async function verifyLoginCode(db: Queryable, target: Target & { code: string }): Promise<string | null> {
  const email = normalizeEmail(target.email);
  const [row] = await db`
    update login_codes set attempts = attempts + 1
    where id = (
      select id from login_codes
      where org_id = ${target.orgId} and email = ${email} and purpose = ${target.purpose}
        and used_at is null and expires_at > now()
      order by created_at desc limit 1)
    returning id, code_hash, attempts`;
  if (!row || row.attempts > MAX_ATTEMPTS) return null;
  if (!safeEqual(row.code_hash, hmac(target.purpose, email, target.code.trim()))) return null;
  return row.id as string;
}

/** Spends a verified code. True for exactly one caller, even if several race with the same code. */
export async function consumeLoginCode(db: Queryable, id: string): Promise<boolean> {
  const used = await db`update login_codes set used_at = now() where id = ${id} and used_at is null returning id`;
  return used.length === 1;
}

/** Verifies and spends a code in one step. */
export async function checkLoginCode(db: Db, target: Target & { code: string }): Promise<boolean> {
  const id = await verifyLoginCode(db, target);
  return id !== null && (await consumeLoginCode(db, id));
}
