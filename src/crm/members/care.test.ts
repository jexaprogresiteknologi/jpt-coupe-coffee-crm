import { afterAll, describe, expect, it } from "vitest";
import { appDb, createAdmin, createMember, createOrg } from "@/test/helpers";
import type { AdminIdentity } from "../admin/audit";
import { createSession } from "../auth/sessions";
import { opening } from "../ledger";
import { editMember } from "./edit";
import { exportMember } from "./export";
import { updateProfile } from "./profile";

const db = appDb();
afterAll(() => db.end());

async function setup(role: "owner" | "staff" = "owner") {
  const orgId = await createOrg(db);
  const user = await createAdmin(db, orgId, { role });
  const admin: AdminIdentity = { id: user.id, orgId, name: "A", role };
  const memberId = await createMember(db, orgId, { name: "Ada", phone: "+6281200000111" });
  await db`update members set phone_verified_at = now(), runchise_customer_id = 42 where id = ${memberId}`;
  return { orgId, admin, memberId };
}
const row = async (id: string) =>
  (await db`select name, email, phone_e164, phone_verified_at, runchise_customer_id from members where id = ${id}`)[0];
const sessions = async (id: string) => (await db`select 1 from sessions where subject_id = ${id}`).length;

describe("editing a member", () => {
  it("lets staff fix a name but not the email or phone", async () => {
    const { admin, memberId } = await setup("staff");
    expect(await editMember(db, admin, memberId, { name: "Ada B" })).toBe("done");
    expect(await editMember(db, admin, memberId, { phoneE164: "+6281200000222" })).toBe("forbidden");
    expect(await editMember(db, admin, memberId, { email: "x@example.test" })).toBe("forbidden");
    expect(await row(memberId)).toMatchObject({ name: "Ada B", phone_e164: "+6281200000111" });
  });

  it("unconfirms a new number and signs out after a new email", async () => {
    const { orgId, admin, memberId } = await setup();
    await createSession(db, { orgId, subjectType: "member", subjectId: memberId });
    expect(await editMember(db, admin, memberId, { phoneE164: "+6281200000222" })).toBe("done");
    expect(await row(memberId)).toMatchObject({ phone_verified_at: null, runchise_customer_id: null });
    expect(await sessions(memberId)).toBe(1);
    expect(await editMember(db, admin, memberId, { email: "new@example.test" })).toBe("done");
    expect(await sessions(memberId)).toBe(0);
  });

  it("refuses another member's number, and keeps values out of the audit log", async () => {
    const { orgId, admin, memberId } = await setup();
    await createMember(db, orgId, { phone: "+6281200000333" });
    expect(await editMember(db, admin, memberId, { phoneE164: "+6281200000333" })).toBe("phone_taken");
    await editMember(db, admin, memberId, { name: "Secret Name" });
    const rows = await db`select after from audit_log where target_id = ${memberId}`;
    expect(rows.map((r) => r.after)).toEqual([{ fields: ["name"] }]);
  });
});

describe("consent and export", () => {
  it("records each change of a marketing choice once, and exports it", async () => {
    const { orgId, admin, memberId } = await setup();
    const who = { orgId, memberId };
    await updateProfile(db, who, { name: "Ada", marketingEmailOk: true, marketingWaOk: false });
    await updateProfile(db, who, { name: "Ada", marketingEmailOk: true, marketingWaOk: false });
    await updateProfile(db, who, { name: "Ada", marketingEmailOk: false, marketingWaOk: false });
    await opening(db, { ...who, ref: "start", stamps: 2 });
    const data = (await exportMember(db, admin, memberId)) as { consents: { granted: boolean }[]; stamps: unknown[] };
    expect(data.consents.map((c) => c.granted)).toEqual([true, false]);
    expect(data.stamps).toHaveLength(1);
    expect(await exportMember(db, { ...admin, orgId: await createOrg(db) }, memberId)).toBeNull();
  });
});
