/**
 * Server-side sessions. The cookie holds a random token; the database holds only its SHA-256, so a
 * leaked table cannot be replayed. Members: 90 days, renewed on use. Admins: 12 hours, fixed.
 */
import type { Db } from "@/db/client";
import { randomToken, sha256 } from "./secret";

export type SubjectType = "member" | "admin";

export const SESSION_POLICY: Record<SubjectType, { ttlSeconds: number; sliding: boolean; cookie: string }> = {
  member: { ttlSeconds: 90 * 24 * 3600, sliding: true, cookie: "rg_session" },
  admin: { ttlSeconds: 12 * 3600, sliding: false, cookie: "rg_admin" },
};

/** A sliding session is only written to when it was last renewed more than this long ago. */
const RENEW_AFTER_SECONDS = 3600;

export type Session = { orgId: string; subjectType: SubjectType; subjectId: string };

export async function createSession(
  db: Db,
  input: Session & { userAgent?: string | null },
): Promise<{ token: string; maxAgeSeconds: number }> {
  const token = randomToken();
  const { ttlSeconds } = SESSION_POLICY[input.subjectType];
  await db`insert into sessions (id_hash, org_id, subject_type, subject_id, expires_at, user_agent)
           values (${sha256(token)}, ${input.orgId}, ${input.subjectType}, ${input.subjectId},
                   now() + make_interval(secs => ${ttlSeconds}), ${input.userAgent?.slice(0, 300) ?? null})`;
  return { token, maxAgeSeconds: ttlSeconds };
}

/** The live session for a cookie token, or null. Renews sliding sessions at most once an hour. */
export async function findSession(db: Db, token: string | undefined | null): Promise<Session | null> {
  if (!token || token.length > 200) return null;
  const [row] = await db`
    select org_id, subject_type, subject_id, last_seen_at from sessions
    where id_hash = ${sha256(token)} and expires_at > now()`;
  if (!row) return null;
  const subjectType = row.subject_type as SubjectType;
  const policy = SESSION_POLICY[subjectType];
  if (policy.sliding) {
    await db`update sessions
             set last_seen_at = now(), expires_at = now() + make_interval(secs => ${policy.ttlSeconds})
             where id_hash = ${sha256(token)} and last_seen_at < now() - make_interval(secs => ${RENEW_AFTER_SECONDS})`;
  }
  return { orgId: row.org_id, subjectType, subjectId: row.subject_id };
}

export async function destroySession(db: Db, token: string | undefined | null): Promise<void> {
  if (!token) return;
  await db`delete from sessions where id_hash = ${sha256(token)}`;
}

/** Signs a person out everywhere (account deletion, blocking). */
export async function destroySessionsFor(db: Db, subjectType: SubjectType, subjectId: string): Promise<void> {
  await db`delete from sessions where subject_type = ${subjectType} and subject_id = ${subjectId}`;
}
