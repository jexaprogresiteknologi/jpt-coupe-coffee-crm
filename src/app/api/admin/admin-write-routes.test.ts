import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createSession } from "@/crm/auth/sessions";
import { authenticateMember } from "@/crm/members";
import { PLACEHOLDER_TIERS } from "@/crm/tiers";
import { TEST_APP_URL } from "@/test/env";
import { appDb, createAdmin, createMember, createOrg } from "@/test/helpers";

vi.stubEnv("DATABASE_URL", TEST_APP_URL);

const sql = appDb();
let orgId: string;
let adjust: typeof import("./members/[id]/adjust/route").POST;
let status: typeof import("./members/[id]/status/route").POST;
let levels: typeof import("./levels/route").POST;
let profile: typeof import("../member/profile/route").POST;

beforeAll(async () => {
  orgId = await createOrg(sql);
  adjust = (await import("./members/[id]/adjust/route")).POST;
  status = (await import("./members/[id]/status/route")).POST;
  levels = (await import("./levels/route")).POST;
  profile = (await import("../member/profile/route")).POST;
});
afterAll(() => sql.end({ timeout: 5 }));

async function signedIn(subjectType: "admin" | "member", subjectId: string, org = orgId) {
  const { token } = await createSession(sql, { orgId: org, subjectType, subjectId });
  return `${subjectType === "admin" ? "rg_admin" : "rg_session"}=${token}`;
}
const adminCookie = async (role: "owner" | "staff", org = orgId) => {
  const admin = await createAdmin(sql, org, { role });
  return signedIn("admin", admin.id, org);
};

const post = (body: unknown, cookie = "", headers: Record<string, string> = {}) =>
  new Request("http://localhost:3000/x", {
    method: "POST",
    headers: { "content-type": "application/json", host: "localhost:3000", cookie, ...headers },
    body: JSON.stringify(body),
  });
const at = (id: string) => ({ params: Promise.resolve({ id }) });
const change = (delta: number, adjustmentId: string = randomUUID()) => ({ delta, reason: "missed_scan", adjustmentId });

const stamps = async (memberId: string) =>
  (await sql`select coalesce(sum(delta), 0)::int as n from stamp_ledger where member_id = ${memberId}`)[0].n;
const audits = async (targetId: string) =>
  (await sql`select action from audit_log where target_id = ${targetId}`).map((r) => r.action);

describe("stamp corrections", () => {
  it("needs an admin session from this site", async () => {
    const id = await createMember(sql, orgId);
    expect((await adjust(post(change(1)), at(id))).status).toBe(401);
    expect((await adjust(post(change(1), await signedIn("member", id)), at(id))).status).toBe(401);
    const cookie = await adminCookie("owner");
    expect((await adjust(post(change(1), cookie, { origin: "https://elsewhere.test" }), at(id))).status).toBe(403);
    expect(await stamps(id)).toBe(0);
  });

  it("writes once per form, with one audit row, within the staff limit", async () => {
    const id = await createMember(sql, orgId);
    const staff = await adminCookie("staff");
    const request = change(5);
    expect((await adjust(post(request, staff), at(id))).status).toBe(200);
    expect((await adjust(post(request, staff), at(id))).status).toBe(200);
    expect((await adjust(post(change(6), staff), at(id))).status).toBe(403);
    expect((await adjust(post(change(0), staff), at(id))).status).toBe(400);
    expect(await stamps(id)).toBe(5);
    expect(await audits(id)).toEqual(["member.adjust_stamps"]);
    expect((await adjust(post(change(20), await adminCookie("owner")), at(id))).status).toBe(200);
    expect(await stamps(id)).toBe(25);
  });

  it("will not go below zero, and cannot reach another organisation's member", async () => {
    const id = await createMember(sql, orgId);
    const owner = await adminCookie("owner");
    expect((await adjust(post(change(-1), owner), at(id))).status).toBe(409);
    expect(await stamps(id)).toBe(0);
    expect(await audits(id)).toEqual([]);
    const outsider = await adminCookie("owner", await createOrg(sql));
    expect((await adjust(post(change(1), outsider), at(id))).status).toBe(404);
  });
});

describe("blocking", () => {
  it("is for owners, and ends the member's session", async () => {
    const id = await createMember(sql, orgId);
    const member = await signedIn("member", id);
    expect((await status(post({ status: "blocked" }, await adminCookie("staff")), at(id))).status).toBe(403);
    expect((await status(post({ status: "blocked" }, await adminCookie("owner")), at(id))).status).toBe(200);
    expect(await authenticateMember(sql, member.split("=")[1])).toBeNull();
    expect(await audits(id)).toEqual(["member.block"]);
  });
});

describe("levels", () => {
  it("can be changed by an owner only, and only to a valid set", async () => {
    const tiers = PLACEHOLDER_TIERS.map((t, i) => ({ ...t, minSpend: i * 100_000 }));
    expect((await levels(post({ tiers }, await adminCookie("staff")))).status).toBe(403);
    const owner = await adminCookie("owner");
    const bad = tiers.map((t) => ({ ...t, minSpend: 0 }));
    expect((await levels(post({ tiers: bad }, owner))).status).toBe(400);
    expect((await levels(post({ tiers }, owner))).status).toBe(200);
    const [saved] = await sql`select tiers from settings where org_id = ${orgId}`;
    expect(saved.tiers).toEqual(tiers);
  });
});

describe("member profile", () => {
  it("changes only the signed-in member's own name and consents", async () => {
    const id = await createMember(sql, orgId, { name: "Before" });
    const other = await createMember(sql, orgId, { name: "Other" });
    const body = { name: "After", marketingEmail: true, marketingWhatsapp: false, id: other };
    expect((await profile(post(body))).status).toBe(401);
    expect((await profile(post(body, await signedIn("member", id)))).status).toBe(200);
    const rows = await sql`select name, marketing_email_ok from members where id in ${sql([id, other])} order by name`;
    expect(rows.map((r) => [r.name, r.marketing_email_ok])).toEqual([["After", true], ["Other", false]]);
  });
});
