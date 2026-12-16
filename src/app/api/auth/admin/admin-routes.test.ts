import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { TEST_APP_URL } from "@/test/env";
import { appDb, createAdmin, createMember, createOrg } from "@/test/helpers";

const pending: Promise<unknown>[] = [];
vi.mock("next/server", () => ({
  after: (fn: () => unknown) => void pending.push(Promise.resolve().then(fn)),
}));
const sendEmail = vi.fn(async (message: { to: string; subject: string; html: string }) => Boolean(message));
vi.mock("@/crm/messaging/email", () => ({ sendEmail }));
vi.stubEnv("DATABASE_URL", TEST_APP_URL);

const sql = appDb();
let orgId: string;
let routes: Record<"request" | "verify" | "logout", (r: Request) => Promise<Response>>;
let memberRoutes: Record<"request" | "verify", (r: Request) => Promise<Response>>;

beforeAll(async () => {
  await createOrg(sql);
  const { getOrgId } = await import("@/crm/org");
  orgId = (await getOrgId(sql))!;
  routes = {
    request: (await import("./request-code/route")).POST,
    verify: (await import("./verify/route")).POST,
    logout: (await import("./logout/route")).POST,
  };
  memberRoutes = {
    request: (await import("../request-code/route")).POST,
    verify: (await import("../verify/route")).POST,
  };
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

async function requestAdminCode(email: string, ip = randomUUID()) {
  const res = await routes.request(post("/api/auth/admin/request-code", { email }, { "cf-connecting-ip": ip }));
  await Promise.all(pending);
  const html = sendEmail.mock.calls.at(-1)?.[0].html ?? "";
  return { res, code: /letter-spacing:0\.25em">(\d{6})</.exec(html)?.[1] };
}

describe("admin sign-in routes", () => {
  it("answers the same for an admin and a stranger; only the admin gets an email", async () => {
    const admin = await createAdmin(sql, orgId);
    const a = await requestAdminCode(admin.email);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    sendEmail.mockClear();
    const b = await requestAdminCode(`stranger-${randomUUID().slice(0, 6)}@example.test`);
    expect(sendEmail).not.toHaveBeenCalled();
    expect(a.res.status).toBe(b.res.status);
    expect(await a.res.json()).toEqual(await b.res.json());
  });

  it("does not send admin codes to members", async () => {
    const email = `m-${randomUUID().slice(0, 8)}@example.test`;
    await createMember(sql, orgId, { email });
    await requestAdminCode(email);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("sets a 12-hour, HttpOnly, Secure, SameSite=Lax cookie named for admins", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      const admin = await createAdmin(sql, orgId);
      const { code } = await requestAdminCode(admin.email);
      const res = await routes.verify(post("/api/auth/admin/verify", { email: admin.email, code }));
      expect(res.status).toBe(200);
      const cookie = res.headers.get("set-cookie")!;
      expect(cookie).toMatch(/^rg_admin=[\w-]{40,};/);
      for (const flag of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/", `Max-Age=${12 * 3600}`]) {
        expect(cookie).toContain(flag);
      }
    } finally {
      vi.stubEnv("NODE_ENV", "test");
    }
  });

  it("fails generically for a wrong code and for a member's code", async () => {
    const admin = await createAdmin(sql, orgId);
    const { code } = await requestAdminCode(admin.email);
    const wrong = code === "000000" ? "111111" : "000000";
    const bad = await routes.verify(post("/api/auth/admin/verify", { email: admin.email, code: wrong }));
    expect(bad.status).toBe(400);
    expect(bad.headers.get("set-cookie")).toBeNull();

    // A member who is also an admin address cannot use the member code in the admin area.
    await createMember(sql, orgId, { email: admin.email });
    const mReq = await memberRoutes.request(post("/api/auth/request-code", { email: admin.email }));
    await Promise.all(pending);
    expect(mReq.status).toBe(200);
    const memberCode = /letter-spacing:0\.25em">(\d{6})</.exec(sendEmail.mock.calls.at(-1)![0].html)![1];
    const crossed = await routes.verify(post("/api/auth/admin/verify", { email: admin.email, code: memberCode }));
    expect(crossed.status).toBe(400);
  });

  it("keeps admin rate limits apart from member ones", async () => {
    const email = `shared-${randomUUID().slice(0, 6)}@example.test`;
    for (let i = 0; i < 6; i++) await memberRoutes.request(post("/api/auth/request-code", { email }));
    expect((await memberRoutes.request(post("/api/auth/request-code", { email }))).status).toBe(429);
    expect((await routes.request(post("/api/auth/admin/request-code", { email }))).status).toBe(200);
  });

  it("logs out: ends the session and clears the cookie", async () => {
    const admin = await createAdmin(sql, orgId);
    const { code } = await requestAdminCode(admin.email);
    const signedIn = await routes.verify(post("/api/auth/admin/verify", { email: admin.email, code }));
    const cookie = signedIn.headers.get("set-cookie")!.split(";")[0];
    const { authenticateAdmin } = await import("@/crm/admin/guard");
    const token = cookie.split("=")[1];
    expect(await authenticateAdmin(sql, token)).not.toBeNull();
    const out = await routes.logout(post("/api/auth/admin/logout", {}, { cookie }));
    expect(out.headers.get("set-cookie")).toMatch(/^rg_admin=; .*Max-Age=0/);
    expect(await authenticateAdmin(sql, token)).toBeNull();
  });
});
