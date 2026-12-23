import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CONSENT_VERSION } from "@/lib/consent";
import { TEST_APP_URL } from "@/test/env";
import { appDb, createMember, createOrg } from "@/test/helpers";

const pending: Promise<unknown>[] = [];
vi.mock("next/server", () => ({
  after: (fn: () => unknown) => void pending.push(Promise.resolve().then(fn)),
}));
const sendEmail = vi.fn(async (message: { to: string; subject: string; html: string }) => Boolean(message));
vi.mock("@/crm/messaging/email", () => ({ sendEmail }));
vi.stubEnv("DATABASE_URL", TEST_APP_URL);

const sql = appDb();
let orgId: string;
let requestCode: (r: Request) => Promise<Response>;
let register: (r: Request) => Promise<Response>;

beforeAll(async () => {
  await createOrg(sql);
  const { getOrgId } = await import("@/crm/org");
  orgId = (await getOrgId(sql))!;
  requestCode = (await import("./request-code/route")).POST;
  register = (await import("./route")).POST;
});
afterAll(() => sql.end({ timeout: 5 }));
beforeEach(() => {
  pending.length = 0;
  sendEmail.mockClear();
});

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost:3000${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", host: "localhost:3000", "cf-connecting-ip": randomUUID(), ...headers },
    body: JSON.stringify(body),
  });

const fresh = () => `join-${randomUUID().slice(0, 8)}@example.test`;
let phoneSeq = Math.floor(Math.random() * 1e6);
const phone = () => `0812${String(++phoneSeq).padStart(7, "0")}`;

async function emailedCode(email: string) {
  const res = await requestCode(post("/api/auth/register/request-code", { email }));
  await Promise.all(pending);
  const html = sendEmail.mock.calls.at(-1)?.[0].html ?? "";
  return { res, code: /letter-spacing:0\.25em">(\d{6})</.exec(html)?.[1] };
}

const body = (email: string, code: string, over: Record<string, unknown> = {}) => ({
  email,
  code,
  name: "Nina New",
  phone: phone(),
  acceptTerms: true,
  ...over,
});

describe("POST /api/auth/register/request-code", () => {
  it("emails a code to a new address and to an existing member alike", async () => {
    const newcomer = await emailedCode(fresh());
    expect(newcomer.code).toMatch(/^\d{6}$/);

    const email = fresh();
    await createMember(sql, orgId, { email });
    sendEmail.mockClear();
    const member = await emailedCode(email);
    expect(member.code).toMatch(/^\d{6}$/);
    expect(member.res.status).toBe(newcomer.res.status);
    expect(await member.res.json()).toEqual({ ok: true });
  });

  it("drops honeypot submissions silently, and rejects bad input", async () => {
    const res = await requestCode(post("/api/auth/register/request-code", { email: fresh(), trap: "http://spam" }));
    await Promise.all(pending);
    expect(res.status).toBe(200);
    expect(sendEmail).not.toHaveBeenCalled();
    expect((await requestCode(post("/api/auth/register/request-code", { email: "nope" }))).status).toBe(400);
    const cross = post("/api/auth/register/request-code", { email: fresh() }, { origin: "https://evil.example" });
    expect((await requestCode(cross)).status).toBe(403);
  });

  it("limits requests per email", async () => {
    const email = fresh();
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await requestCode(post("/api/auth/register/request-code", { email }))).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
  });
});

describe("POST /api/auth/register", () => {
  it("creates the member, stores consents, and sets the member cookie", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      const email = fresh();
      const { code } = await emailedCode(email);
      const res = await register(
        post("/api/auth/register", body(email, code!, { birthMonth: 12, birthDay: 25, marketingEmail: true, phone: "+62 812-9000-1234" })),
      );
      expect(res.status).toBe(200);
      const cookie = res.headers.get("set-cookie")!;
      expect(cookie).toMatch(/^rg_session=[\w-]{40,};/);
      for (const flag of ["HttpOnly", "Secure", "SameSite=Lax", `Max-Age=${90 * 86400}`]) expect(cookie).toContain(flag);
      const [m] = await sql`select name, phone_e164, birth_month, birth_day, marketing_email_ok, marketing_wa_ok, consent_version
                            from members where org_id = ${orgId} and email = ${email}`;
      expect(m).toEqual({
        name: "Nina New", phone_e164: "+6281290001234", birth_month: 12, birth_day: 25,
        marketing_email_ok: true, marketing_wa_ok: false, consent_version: CONSENT_VERSION,
      });
    } finally {
      vi.stubEnv("NODE_ENV", "test");
    }
  });

  it("requires agreement to the terms", async () => {
    const email = fresh();
    const { code } = await emailedCode(email);
    const res = await register(post("/api/auth/register", body(email, code!, { acceptTerms: false })));
    expect(res.status).toBe(400);
    expect((await res.json()).field).toBe("acceptTerms");
    expect(await sql`select 1 from members where org_id = ${orgId} and email = ${email}`).toHaveLength(0);
  });

  it.each([
    ["a name that is too long", { name: "x".repeat(81) }, "name"],
    ["an empty name", { name: "  " }, "name"],
    ["a phone number that is not Indonesian mobile", { phone: "+14155550123" }, "phone"],
    ["a birthday with only a month", { birthMonth: 5 }, "birthDay"],
    ["a day that does not exist", { birthMonth: 4, birthDay: 31 }, "birthDay"],
    ["a 30th of February", { birthMonth: 2, birthDay: 30 }, "birthDay"],
  ])("rejects %s", async (_label, over, field) => {
    const email = fresh();
    const { code } = await emailedCode(email);
    const res = await register(post("/api/auth/register", body(email, code!, over)));
    expect(res.status).toBe(400);
    expect((await res.json()).field).toBe(field);
  });

  it("fails generically for a wrong code", async () => {
    const email = fresh();
    const { code } = await emailedCode(email);
    const wrong = code === "000000" ? "111111" : "000000";
    const res = await register(post("/api/auth/register", body(email, wrong)));
    expect(res.status).toBe(400);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("answers 409 for an email that is already a member, without touching them", async () => {
    const email = fresh();
    await createMember(sql, orgId, { email, name: "Original" });
    const { code } = await emailedCode(email);
    const res = await register(post("/api/auth/register", body(email, code!)));
    expect(res.status).toBe(409);
    expect((await res.json()).reason).toBe("email_taken");
    expect((await sql`select name from members where org_id = ${orgId} and email = ${email}`)[0].name).toBe("Original");
  });

  it("answers 409 for a taken number, and the same code works after fixing it", async () => {
    await createMember(sql, orgId, { phone: "+628123450000" });
    const email = fresh();
    const { code } = await emailedCode(email);
    const clash = await register(post("/api/auth/register", body(email, code!, { phone: "0812-3450-000" })));
    expect(clash.status).toBe(409);
    expect((await clash.json()).reason).toBe("phone_taken");
    const ok = await register(post("/api/auth/register", body(email, code!, { phone: phone() })));
    expect(ok.status).toBe(200);
  });

  it("drops honeypot submissions", async () => {
    const email = fresh();
    const { code } = await emailedCode(email);
    const res = await register(post("/api/auth/register", body(email, code!, { trap: "x" })));
    expect(res.status).toBe(400);
    expect(await sql`select 1 from members where org_id = ${orgId} and email = ${email}`).toHaveLength(0);
  });
});
