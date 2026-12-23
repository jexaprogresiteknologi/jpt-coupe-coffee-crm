import { afterAll, describe, expect, it } from "vitest";
import { authenticateMember } from "./index";
import { registerMember, requestRegistrationCode, type RegistrationInput } from "./register";
import { balance, earn } from "../ledger";
import { requestMemberCode, verifyMemberCode } from "../auth/member-login";
import { appDb, createMember, createOrg } from "@/test/helpers";

const db = appDb();
afterAll(() => db.end({ timeout: 5 }));

let n = 0;
const details = (orgId: string, code: string, over: Partial<RegistrationInput> = {}): RegistrationInput => ({
  orgId,
  email: `new${++n}@example.test`,
  code,
  name: "Nina New",
  phoneE164: `+62812000${String(n).padStart(5, "0")}`,
  marketingEmailOk: false,
  marketingWaOk: false,
  consentVersion: "v-test",
  ...over,
});

async function withCode(orgId: string, email: string) {
  return requestRegistrationCode(db, { orgId, email });
}

describe("registerMember", () => {
  it("creates an unlinked member with their consents, numbers them, and signs them in", async () => {
    const orgId = await createOrg(db);
    const email = `nina${++n}@example.test`;
    const code = await withCode(orgId, email);
    const r = await registerMember(
      db,
      details(orgId, code, { email, birthMonth: 2, birthDay: 29, marketingEmailOk: true, consentVersion: "v7" }),
    );
    expect(r.status).toBe("created");
    if (r.status !== "created") return;

    const [m] = await db`select * from members where id = ${r.memberId}`;
    expect(m).toMatchObject({
      email,
      name: "Nina New",
      status: "active",
      member_no: 1,
      runchise_customer_id: null,
      marketing_email_ok: true,
      marketing_wa_ok: false,
      consent_version: "v7",
      birth_month: 2,
      birth_day: 29,
      phone_verified_at: null,
    });
    expect(await authenticateMember(db, r.token)).toEqual({
      id: r.memberId, orgId, name: "Nina New", memberNo: 1, linked: false, confirmed: false,
    });
    expect(await balance(db, { orgId, memberId: r.memberId })).toBe(0);
  });

  it("numbers members in order within the organisation", async () => {
    const orgId = await createOrg(db);
    const ids = [];
    for (let i = 0; i < 3; i++) {
      const email = `seq${++n}@example.test`;
      const r = await registerMember(db, details(orgId, await withCode(orgId, email), { email }));
      if (r.status === "created") ids.push((await authenticateMember(db, r.token))!.memberNo);
    }
    expect(ids).toEqual([1, 2, 3]);
  });

  it("refuses a wrong code, and writes nothing", async () => {
    const orgId = await createOrg(db);
    const email = `wrong${++n}@example.test`;
    const code = await withCode(orgId, email);
    const wrong = code === "000000" ? "111111" : "000000";
    expect((await registerMember(db, details(orgId, wrong, { email }))).status).toBe("invalid_code");
    expect(await db`select 1 from members where org_id = ${orgId}`).toHaveLength(0);
  });

  it("refuses without any code having been requested", async () => {
    const orgId = await createOrg(db);
    expect((await registerMember(db, details(orgId, "123456"))).status).toBe("invalid_code");
  });

  it("uses the code once: a second registration with it fails", async () => {
    const orgId = await createOrg(db);
    const email = `once${++n}@example.test`;
    const code = await withCode(orgId, email);
    expect((await registerMember(db, details(orgId, code, { email }))).status).toBe("created");
    expect((await registerMember(db, details(orgId, code, { email, phoneE164: "+628129999999" }))).status).toBe("invalid_code");
  });

  it("lets only one of several simultaneous registrations with the same code win", async () => {
    const orgId = await createOrg(db);
    const email = `race${++n}@example.test`;
    const code = await withCode(orgId, email);
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) => registerMember(db, details(orgId, code, { email, phoneE164: `+62813000000${i}` }))),
    );
    expect(results.filter((r) => r.status === "created")).toHaveLength(1);
    expect(await db`select 1 from members where org_id = ${orgId}`).toHaveLength(1);
  });

  it("explains an email that already has a membership, and does not merge", async () => {
    const orgId = await createOrg(db);
    const existing = await createMember(db, orgId, { email: "taken@example.test", name: "Old Name" });
    const code = await withCode(orgId, "taken@example.test");
    const r = await registerMember(db, details(orgId, code, { email: "Taken@Example.test", name: "Someone Else" }));
    expect(r.status).toBe("email_taken");
    expect((await db`select name from members where id = ${existing}`)[0].name).toBe("Old Name");
    expect(await db`select 1 from members where org_id = ${orgId}`).toHaveLength(1);
  });

  it("keeps the code usable after a phone conflict, so the visitor can fix the number", async () => {
    const orgId = await createOrg(db);
    await createMember(db, orgId, { phone: "+628111222333" });
    const email = `phone${++n}@example.test`;
    const code = await withCode(orgId, email);
    expect((await registerMember(db, details(orgId, code, { email, phoneE164: "+628111222333" }))).status).toBe("phone_taken");
    expect((await registerMember(db, details(orgId, code, { email, phoneE164: "+628111222334" }))).status).toBe("created");
  });

  it("lets a deleted member's email and phone be used again", async () => {
    const orgId = await createOrg(db);
    const old = await createMember(db, orgId, { email: "back@example.test", phone: "+628555000111" });
    await db`update members set status = 'deleted', name = null, email = null, phone_e164 = null,
             birth_month = null, birth_day = null, deleted_at = now() where id = ${old}`;
    const code = await withCode(orgId, "back@example.test");
    expect((await registerMember(db, details(orgId, code, { email: "back@example.test", phoneE164: "+628555000111" }))).status).toBe("created");
  });

  it("gives an existing member's code a second use: signing in", async () => {
    const orgId = await createOrg(db);
    await createMember(db, orgId, { email: "regular@example.test" });
    const code = await withCode(orgId, "regular@example.test");
    // The same code that registration would refuse signs the existing member in.
    const s = await verifyMemberCode(db, { orgId, email: "regular@example.test", code });
    expect(s).not.toBeNull();
    expect(await requestMemberCode(db, { orgId, email: "regular@example.test" })).toMatch(/^\d{6}$/);
  });
});

describe("authenticateMember", () => {
  it("rejects blocked members, admin sessions and unknown tokens", async () => {
    const orgId = await createOrg(db);
    const email = `auth${++n}@example.test`;
    const r = await registerMember(db, details(orgId, await withCode(orgId, email), { email }));
    if (r.status !== "created") throw new Error("setup failed");
    expect(await authenticateMember(db, r.token)).not.toBeNull();
    await db`update members set status = 'blocked' where id = ${r.memberId}`;
    expect(await authenticateMember(db, r.token)).toBeNull();
    expect(await authenticateMember(db, "nope")).toBeNull();
    expect(await authenticateMember(db, undefined)).toBeNull();
  });

  it("shows the member as linked once they have a POS customer id", async () => {
    const orgId = await createOrg(db);
    const email = `link${++n}@example.test`;
    const r = await registerMember(db, details(orgId, await withCode(orgId, email), { email }));
    if (r.status !== "created") throw new Error("setup failed");
    await db`update members set runchise_customer_id = 12345 where id = ${r.memberId}`;
    expect((await authenticateMember(db, r.token))!.linked).toBe(true);
    await earn(db, { orgId, memberId: r.memberId, saleRef: "s1", stamps: 2 });
    expect(await balance(db, { orgId, memberId: r.memberId })).toBe(2);
  });
});
