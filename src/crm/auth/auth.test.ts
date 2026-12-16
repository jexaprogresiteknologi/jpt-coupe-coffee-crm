import { afterAll, describe, expect, it } from "vitest";
import { checkLoginCode, issueLoginCode, MAX_ATTEMPTS } from "./codes";
import { LIMITS, requestMemberCode, verifyMemberCode, withinRequestLimits } from "./member-login";
import { allow, rateKey } from "./rate-limit";
import { createSession, destroySession, destroySessionsFor, findSession, SESSION_POLICY } from "./sessions";
import { purgeAuthData } from "../jobs/purge-auth-data";
import { appDb, createMember, createOrg } from "@/test/helpers";

const db = appDb();
afterAll(() => db.end({ timeout: 5 }));

const quiet = { info() {}, warn() {}, error() {} };

async function setup(email = "regular@example.test") {
  const orgId = await createOrg(db);
  const memberId = await createMember(db, orgId, { email });
  return { orgId, memberId, email };
}

describe("login codes", () => {
  it("accepts the right code once", async () => {
    const { orgId, email } = await setup();
    const code = await issueLoginCode(db, { orgId, email, purpose: "member" });
    expect(code).toMatch(/^\d{6}$/);
    expect(await checkLoginCode(db, { orgId, email, purpose: "member", code })).toBe(true);
    expect(await checkLoginCode(db, { orgId, email, purpose: "member", code })).toBe(false);
  });

  it("stores only a hash, not the code", async () => {
    const { orgId, email } = await setup();
    const code = await issueLoginCode(db, { orgId, email, purpose: "member" });
    const [row] = await db`select code_hash from login_codes where org_id = ${orgId}`;
    expect(row.code_hash).not.toContain(code);
    expect(row.code_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("expires after 10 minutes", async () => {
    const { orgId, email } = await setup();
    const code = await issueLoginCode(db, { orgId, email, purpose: "member" });
    const [row] = await db`select extract(epoch from (expires_at - created_at))::int as ttl from login_codes where org_id = ${orgId}`;
    expect(Math.round(row.ttl / 60)).toBe(10);
    await db`update login_codes set expires_at = now() - interval '1 second' where org_id = ${orgId}`;
    expect(await checkLoginCode(db, { orgId, email, purpose: "member", code })).toBe(false);
  });

  it("dies after 5 wrong tries, even for the right code", async () => {
    const { orgId, email } = await setup();
    const code = await issueLoginCode(db, { orgId, email, purpose: "member" });
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      expect(await checkLoginCode(db, { orgId, email, purpose: "member", code: wrong })).toBe(false);
    }
    expect(await checkLoginCode(db, { orgId, email, purpose: "member", code })).toBe(false);
  });

  it("still accepts the right code on the fifth try", async () => {
    const { orgId, email } = await setup();
    const code = await issueLoginCode(db, { orgId, email, purpose: "member" });
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < MAX_ATTEMPTS - 1; i++) await checkLoginCode(db, { orgId, email, purpose: "member", code: wrong });
    expect(await checkLoginCode(db, { orgId, email, purpose: "member", code })).toBe(true);
  });

  it("a newer code replaces the older one", async () => {
    const { orgId, email } = await setup();
    const first = await issueLoginCode(db, { orgId, email, purpose: "member" });
    const second = await issueLoginCode(db, { orgId, email, purpose: "member" });
    if (first !== second) expect(await checkLoginCode(db, { orgId, email, purpose: "member", code: first })).toBe(false);
    expect(await checkLoginCode(db, { orgId, email, purpose: "member", code: second })).toBe(true);
  });

  it("is bound to its purpose and email", async () => {
    const { orgId, email } = await setup();
    const code = await issueLoginCode(db, { orgId, email, purpose: "member" });
    expect(await checkLoginCode(db, { orgId, email, purpose: "admin", code })).toBe(false);
    expect(await checkLoginCode(db, { orgId, email: "other@example.test", purpose: "member", code })).toBe(false);
    expect(await checkLoginCode(db, { orgId, email: email.toUpperCase(), purpose: "member", code })).toBe(true);
  });

  it("lets only one of two simultaneous verifications win", async () => {
    const { orgId, email } = await setup();
    const code = await issueLoginCode(db, { orgId, email, purpose: "member" });
    const results = await Promise.all(
      Array.from({ length: 4 }, () => checkLoginCode(db, { orgId, email, purpose: "member", code })),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
  });
});

describe("member sign-in", () => {
  it("gives no code and writes nothing for an unknown email", async () => {
    const { orgId } = await setup();
    expect(await requestMemberCode(db, { orgId, email: "nobody@example.test" })).toBeNull();
    expect(await db`select 1 from login_codes where org_id = ${orgId}`).toHaveLength(0);
  });

  it("gives no code to blocked or deleted members", async () => {
    const { orgId, memberId, email } = await setup();
    await db`update members set status = 'blocked' where id = ${memberId}`;
    expect(await requestMemberCode(db, { orgId, email })).toBeNull();
  });

  it("signs a member in and creates a session", async () => {
    const { orgId, memberId, email } = await setup();
    const code = (await requestMemberCode(db, { orgId, email }))!;
    const s = (await verifyMemberCode(db, { orgId, email, code, userAgent: "test" }))!;
    expect(s.memberId).toBe(memberId);
    expect(await findSession(db, s.token)).toEqual({ orgId, subjectType: "member", subjectId: memberId });
  });

  it("refuses a wrong code and an unknown member", async () => {
    const { orgId, email } = await setup();
    const code = (await requestMemberCode(db, { orgId, email }))!;
    const wrong = code === "000000" ? "111111" : "000000";
    expect(await verifyMemberCode(db, { orgId, email, code: wrong })).toBeNull();
    expect(await verifyMemberCode(db, { orgId, email: "nobody@example.test", code })).toBeNull();
  });
});

describe("sessions", () => {
  it("stores a hash of the token, never the token", async () => {
    const { orgId, memberId } = await setup();
    const { token } = await createSession(db, { orgId, subjectType: "member", subjectId: memberId });
    const rows = await db`select id_hash from sessions where subject_id = ${memberId}`;
    expect(rows[0].id_hash).not.toBe(token);
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it("lasts 90 days for members and 12 hours for admins", async () => {
    const { orgId, memberId } = await setup();
    const m = await createSession(db, { orgId, subjectType: "member", subjectId: memberId });
    const a = await createSession(db, { orgId, subjectType: "admin", subjectId: memberId });
    expect(m.maxAgeSeconds).toBe(90 * 86400);
    expect(a.maxAgeSeconds).toBe(12 * 3600);
    expect(SESSION_POLICY.member.sliding).toBe(true);
    expect(SESSION_POLICY.admin.sliding).toBe(false);
  });

  it("ignores unknown, expired and signed-out sessions", async () => {
    const { orgId, memberId } = await setup();
    expect(await findSession(db, "nope")).toBeNull();
    expect(await findSession(db, undefined)).toBeNull();
    const { token } = await createSession(db, { orgId, subjectType: "member", subjectId: memberId });
    await db`update sessions set expires_at = now() - interval '1 second' where subject_id = ${memberId}`;
    expect(await findSession(db, token)).toBeNull();
    const again = await createSession(db, { orgId, subjectType: "member", subjectId: memberId });
    await destroySession(db, again.token);
    expect(await findSession(db, again.token)).toBeNull();
  });

  it("renews a member session on use, but not an admin one", async () => {
    const { orgId, memberId } = await setup();
    const m = await createSession(db, { orgId, subjectType: "member", subjectId: memberId });
    const a = await createSession(db, { orgId, subjectType: "admin", subjectId: memberId });
    await db`update sessions set last_seen_at = now() - interval '2 hours', expires_at = now() + interval '1 day'
             where subject_id = ${memberId}`;
    await findSession(db, m.token);
    await findSession(db, a.token);
    const rows = await db`select subject_type, expires_at > now() + interval '80 days' as renewed
                          from sessions where subject_id = ${memberId} order by subject_type`;
    expect(Object.fromEntries(rows.map((r) => [r.subject_type, r.renewed]))).toEqual({ admin: false, member: true });
  });

  it("can sign a person out everywhere", async () => {
    const { orgId, memberId } = await setup();
    const one = await createSession(db, { orgId, subjectType: "member", subjectId: memberId });
    const two = await createSession(db, { orgId, subjectType: "member", subjectId: memberId });
    await destroySessionsFor(db, "member", memberId);
    expect(await findSession(db, one.token)).toBeNull();
    expect(await findSession(db, two.token)).toBeNull();
  });
});

describe("rate limits", () => {
  it("allows up to the limit inside the window, then refuses", async () => {
    const orgId = await createOrg(db);
    const key = rateKey("t", "someone");
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await allow(db, { orgId, key, limit: 3, windowSeconds: 600 }));
    expect(results).toEqual([true, true, true, false, false]);
    expect(key).not.toContain("someone");
  });

  it("forgets hits outside the window", async () => {
    const orgId = await createOrg(db);
    const key = rateKey("t", "later");
    for (let i = 0; i < 3; i++) await allow(db, { orgId, key, limit: 3, windowSeconds: 600 });
    await db`update rate_limit_hits set hit_at = now() - interval '11 minutes' where org_id = ${orgId}`;
    expect(await allow(db, { orgId, key, limit: 3, windowSeconds: 600 })).toBe(true);
  });

  it("limits code requests per email regardless of address, and per address regardless of email", async () => {
    const orgId = await createOrg(db);
    for (let i = 0; i < LIMITS.requestPerEmail; i++) expect(await withinRequestLimits(db, orgId, `10.0.0.${i}`, "a@example.test")).toBe(true);
    expect(await withinRequestLimits(db, orgId, "10.9.9.9", "a@example.test")).toBe(false);
    for (let i = 0; i < LIMITS.requestPerIp; i++) expect(await withinRequestLimits(db, orgId, "10.1.1.1", `u${i}@example.test`)).toBe(true);
    expect(await withinRequestLimits(db, orgId, "10.1.1.1", "fresh@example.test")).toBe(false);
  });
});

describe("purge-auth-data", () => {
  it("deletes old codes, hits and long-expired sessions only", async () => {
    const { orgId, memberId } = await setup();
    await db`insert into login_codes (org_id, email, code_hash, purpose, expires_at, created_at) values
      (${orgId}, 'old@example.test', 'h', 'member', now(), now() - interval '2 days'),
      (${orgId}, 'new@example.test', 'h', 'member', now() + interval '10 minutes', now())`;
    await db`insert into rate_limit_hits (org_id, key, hit_at) values
      (${orgId}, 'k', now() - interval '2 days'), (${orgId}, 'k', now())`;
    await db`insert into sessions (id_hash, org_id, subject_type, subject_id, expires_at) values
      ('s-old', ${orgId}, 'member', ${memberId}, now() - interval '2 days'),
      ('s-new', ${orgId}, 'member', ${memberId}, now() + interval '1 day')`;
    await purgeAuthData.run({ db, log: quiet });
    expect((await db`select email from login_codes where org_id = ${orgId}`).map((r) => r.email)).toEqual(["new@example.test"]);
    expect(await db`select 1 from rate_limit_hits where org_id = ${orgId}`).toHaveLength(1);
    expect((await db`select id_hash from sessions where org_id = ${orgId}`).map((r) => r.id_hash)).toEqual(["s-new"]);
  });
});
