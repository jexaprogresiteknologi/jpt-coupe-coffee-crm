import { afterAll, describe, expect, it } from "vitest";
import { performAdminAction, writeAudit, type AdminIdentity } from "./audit";
import { authenticateAdmin, hasRole } from "./guard";
import { requestAdminCode, verifyAdminCode } from "./login";
import { createOwner } from "./owner";
import { requestMemberCode, verifyMemberCode } from "../auth/member-login";
import { createSession } from "../auth/sessions";
import { appDb, createAdmin, createMember, createOrg, isolatedDb } from "@/test/helpers";

const db = appDb();
afterAll(() => db.end({ timeout: 5 }));

async function signIn(orgId: string, email: string) {
  const code = (await requestAdminCode(db, { orgId, email }))!;
  return (await verifyAdminCode(db, { orgId, email, code }))!;
}

describe("admin sign-in", () => {
  it("gives codes only to active admins", async () => {
    const orgId = await createOrg(db);
    const active = await createAdmin(db, orgId);
    const inactive = await createAdmin(db, orgId, { active: false });
    await createMember(db, orgId, { email: "member@example.test" });
    expect(await requestAdminCode(db, { orgId, email: active.email })).toMatch(/^\d{6}$/);
    expect(await requestAdminCode(db, { orgId, email: inactive.email })).toBeNull();
    expect(await requestAdminCode(db, { orgId, email: "member@example.test" })).toBeNull();
    expect(await requestAdminCode(db, { orgId, email: "nobody@example.test" })).toBeNull();
  });

  it("opens a 12-hour admin session and records the sign-in in the audit log", async () => {
    const orgId = await createOrg(db);
    const admin = await createAdmin(db, orgId, { role: "owner", name: "Olive Owner" });
    const s = await signIn(orgId, admin.email);
    expect(s.maxAgeSeconds).toBe(12 * 3600);
    expect(await authenticateAdmin(db, s.token)).toEqual({ id: admin.id, orgId, name: "Olive Owner", role: "owner" });
    const audit = await db`select action from audit_log where org_id = ${orgId}`;
    expect(audit.map((r) => r.action)).toEqual(["admin.sign_in"]);
  });

  it("does not accept a member's code for the admin area, nor an admin's code for the member area", async () => {
    const orgId = await createOrg(db);
    const admin = await createAdmin(db, orgId);
    await createMember(db, orgId, { email: admin.email }); // same address, both roles
    const adminCode = (await requestAdminCode(db, { orgId, email: admin.email }))!;
    expect(await verifyMemberCode(db, { orgId, email: admin.email, code: adminCode })).toBeNull();
    const memberCode = (await requestMemberCode(db, { orgId, email: admin.email }))!;
    expect(await verifyAdminCode(db, { orgId, email: admin.email, code: memberCode })).toBeNull();
  });
});

describe("authenticateAdmin", () => {
  it("rejects a member session even if the ids line up", async () => {
    const orgId = await createOrg(db);
    const memberId = await createMember(db, orgId);
    const member = await createSession(db, { orgId, subjectType: "member", subjectId: memberId });
    expect(await authenticateAdmin(db, member.token)).toBeNull();
    // A member session pointed at an admin's id is still a member session.
    const admin = await createAdmin(db, orgId);
    const forged = await createSession(db, { orgId, subjectType: "member", subjectId: admin.id });
    expect(await authenticateAdmin(db, forged.token)).toBeNull();
  });

  it("rejects no token, unknown tokens, and admins deactivated after signing in", async () => {
    const orgId = await createOrg(db);
    const admin = await createAdmin(db, orgId);
    expect(await authenticateAdmin(db, undefined)).toBeNull();
    expect(await authenticateAdmin(db, "garbage")).toBeNull();
    const s = await signIn(orgId, admin.email);
    expect(await authenticateAdmin(db, s.token)).not.toBeNull();
    await db`update admin_users set active = false where id = ${admin.id}`;
    expect(await authenticateAdmin(db, s.token)).toBeNull();
  });

  it("rejects an expired admin session", async () => {
    const orgId = await createOrg(db);
    const admin = await createAdmin(db, orgId);
    const s = await signIn(orgId, admin.email);
    await db`update sessions set expires_at = now() - interval '1 second' where subject_id = ${admin.id}`;
    expect(await authenticateAdmin(db, s.token)).toBeNull();
  });

  it("lets owners do what staff can, but not the other way round", () => {
    expect(hasRole({ role: "owner" }, "owner")).toBe(true);
    expect(hasRole({ role: "owner" }, "staff")).toBe(true);
    expect(hasRole({ role: "staff" }, "staff")).toBe(true);
    expect(hasRole({ role: "staff" }, "owner")).toBe(false);
  });
});

describe("audit", () => {
  async function actor(role: "owner" | "staff" = "staff"): Promise<AdminIdentity> {
    const orgId = await createOrg(db);
    const a = await createAdmin(db, orgId, { role });
    return { id: a.id, orgId, name: "Test Admin", role };
  }

  it("every admin write creates an audit row with who, what and before/after", async () => {
    const admin = await actor();
    const memberId = await createMember(db, admin.orgId);
    await performAdminAction(
      db,
      admin,
      { action: "member.block", targetType: "member", targetId: memberId, before: { status: "active" }, after: { status: "blocked" } },
      async (tx) => void (await tx`update members set status = 'blocked' where id = ${memberId}`),
    );
    const [row] = await db`select * from audit_log where org_id = ${admin.orgId}`;
    expect(row).toMatchObject({
      admin_user_id: admin.id,
      action: "member.block",
      target_type: "member",
      target_id: memberId,
      before: { status: "active" },
      after: { status: "blocked" },
    });
    expect((await db`select status from members where id = ${memberId}`)[0].status).toBe("blocked");
  });

  it("writes nothing if the change fails, and no change if the audit fails", async () => {
    const admin = await actor();
    const memberId = await createMember(db, admin.orgId);
    await expect(
      performAdminAction(db, admin, { action: "member.block" }, async (tx) => {
        await tx`update members set status = 'blocked' where id = ${memberId}`;
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await db`select 1 from audit_log where org_id = ${admin.orgId}`).toHaveLength(0);

    // An audit row that cannot be written (unknown admin) takes the change down with it.
    await expect(
      performAdminAction(db, { ...admin, id: "00000000-0000-0000-0000-000000000000" }, { action: "member.block" }, async (tx) => {
        await tx`update members set status = 'blocked' where id = ${memberId}`;
      }),
    ).rejects.toThrow();
    expect((await db`select status from members where id = ${memberId}`)[0].status).toBe("active");
  });

  it("cannot be edited or deleted through the app role", async () => {
    const admin = await actor();
    await writeAudit(db, admin, { action: "x" });
    await expect(db`update audit_log set action = 'y' where org_id = ${admin.orgId}`).rejects.toThrow(/permission denied/);
    await expect(db`delete from audit_log where org_id = ${admin.orgId}`).rejects.toThrow(/permission denied/);
  });
});

describe("createOwner (first run)", () => {
  it("creates the organisation, settings and owner, then is safe to run again", async () => {
    const iso = await isolatedDb();
    try {
      await expect(createOwner(iso.db, { email: "boss@example.test", name: "Boss" })).rejects.toThrow(/--org-slug/);
      const first = await createOwner(iso.db, {
        email: "Boss@Example.test",
        name: "Boss",
        org: { slug: "acme", name: "Acme Cafe" },
      });
      expect(first.created).toBe(true);
      const [admin] = await iso.db`select email, role, active from admin_users where id = ${first.adminId}`;
      expect(admin).toEqual({ email: "boss@example.test", role: "owner", active: true });
      expect(await iso.db`select 1 from settings where org_id = ${first.orgId}`).toHaveLength(1);

      await iso.db`update admin_users set role = 'staff', active = false where id = ${first.adminId}`;
      const second = await createOwner(iso.db, { email: "boss@example.test", name: "Boss" });
      expect(second).toMatchObject({ created: false, adminId: first.adminId, orgId: first.orgId });
      expect((await iso.db`select role, active from admin_users where id = ${first.adminId}`)[0]).toEqual({
        role: "owner",
        active: true,
      });
      expect(await iso.db`select 1 from orgs`).toHaveLength(1);
      const actions = (await iso.db`select action from audit_log order by created_at`).map((r) => r.action);
      expect(actions).toEqual(["admin.owner_created", "admin.owner_restored"]);
    } finally {
      await iso.drop();
    }
  });

  it("rejects a bad email or an empty name", async () => {
    const iso = await isolatedDb();
    try {
      const org = { slug: "acme", name: "Acme" };
      await expect(createOwner(iso.db, { email: "nope", name: "Boss", org })).rejects.toThrow(/email/);
      await expect(createOwner(iso.db, { email: "a@example.test", name: "  ", org })).rejects.toThrow(/Name/);
      expect(await iso.db`select 1 from orgs`).toHaveLength(0);
    } finally {
      await iso.drop();
    }
  });
});
