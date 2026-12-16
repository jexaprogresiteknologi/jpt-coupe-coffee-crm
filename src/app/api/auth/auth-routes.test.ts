import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { TEST_APP_URL } from "@/test/env";
import { appDb, createMember, createOrg } from "@/test/helpers";

// `after` only works inside a Next.js request; here it runs the callback and lets the test wait for it.
const pending: Promise<unknown>[] = [];
vi.mock("next/server", () => ({
  after: (fn: () => unknown) => void pending.push(Promise.resolve().then(fn)),
}));
const sendEmail = vi.fn(async (message: { to: string; subject: string; html: string }) => Boolean(message));
vi.mock("@/crm/messaging/email", () => ({ sendEmail }));

vi.stubEnv("DATABASE_URL", TEST_APP_URL);

const sql = appDb();
let routes: {
  request: (r: Request) => Promise<Response>;
  verify: (r: Request) => Promise<Response>;
  logout: (r: Request) => Promise<Response>;
};
let orgId: string;

beforeAll(async () => {
  await createOrg(sql); // make sure an organisation exists; the routes use the oldest one
  const { getOrgId } = await import("@/crm/org");
  orgId = (await getOrgId(sql))!;
  routes = {
    request: (await import("./request-code/route")).POST,
    verify: (await import("./verify/route")).POST,
    logout: (await import("./logout/route")).POST,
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

async function newMember() {
  const email = `m-${randomUUID().slice(0, 8)}@example.test`;
  await createMember(sql, orgId, { email });
  return email;
}

/** Requests a code and returns what would have been emailed. */
async function requestCode(email: string, ip = randomUUID()) {
  const res = await routes.request(post("/api/auth/request-code", { email }, { "cf-connecting-ip": ip }));
  await Promise.all(pending);
  const html = sendEmail.mock.calls.at(-1)?.[0].html ?? "";
  return { res, code: /letter-spacing:0\.25em">(\d{6})</.exec(html)?.[1] };
}

describe("POST /api/auth/request-code", () => {
  it("answers the same for a member and a stranger, and only emails the member", async () => {
    const member = await newMember();
    const a = await requestCode(member);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].to).toBe(member);
    sendEmail.mockClear();
    const b = await requestCode(`stranger-${randomUUID().slice(0, 6)}@example.test`);
    expect(sendEmail).not.toHaveBeenCalled();

    expect(a.res.status).toBe(b.res.status);
    expect(await a.res.json()).toEqual(await b.res.json());
    expect(a.res.headers.get("set-cookie")).toBeNull();
  });

  it("rejects a malformed email and cross-site posts", async () => {
    expect((await routes.request(post("/api/auth/request-code", { email: "nope" }))).status).toBe(400);
    expect((await routes.request(post("/api/auth/request-code", {}))).status).toBe(400);
    const cross = post("/api/auth/request-code", { email: "a@example.test" }, { origin: "https://evil.example" });
    expect((await routes.request(cross)).status).toBe(403);
  });

  it("limits requests per email", async () => {
    const email = await newMember();
    const statuses = [];
    for (let i = 0; i < 7; i++) statuses.push((await requestCode(email)).res.status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429, 429]);
  });
});

describe("POST /api/auth/verify", () => {
  const verify = (email: string, code: string) => routes.verify(post("/api/auth/verify", { email, code }));

  it("signs in with the emailed code and sets a hardened cookie", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      const email = await newMember();
      const { code } = await requestCode(email);
      const res = await verify(email, code!);
      expect(res.status).toBe(200);
      const cookie = res.headers.get("set-cookie")!;
      expect(cookie).toMatch(/^rg_session=[\w-]{40,};/);
      for (const flag of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/", `Max-Age=${90 * 86400}`]) {
        expect(cookie).toContain(flag);
      }
      // the code cannot be used twice
      expect((await verify(email, code!)).status).toBe(400);
    } finally {
      vi.stubEnv("NODE_ENV", "test");
    }
  });

  it("fails the same way for a wrong code, an expired code and a stranger", async () => {
    const email = await newMember();
    const { code } = await requestCode(email);
    const wrong = code === "000000" ? "111111" : "000000";
    const bad = await verify(email, wrong);
    expect(bad.status).toBe(400);
    expect(bad.headers.get("set-cookie")).toBeNull();

    await sql`update login_codes set expires_at = now() - interval '1 second' where org_id = ${orgId} and email = ${email}`;
    const expired = await verify(email, code!);
    const stranger = await verify("who@example.test", "123456");
    const expected = await bad.json();
    expect(expired.status).toBe(400);
    expect(stranger.status).toBe(400);
    expect(await expired.json()).toEqual(expected);
    expect(await stranger.json()).toEqual(expected);
  });

  it("locks the code after 5 wrong tries", async () => {
    const email = await newMember();
    const { code } = await requestCode(email);
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) await verify(email, wrong);
    expect((await verify(email, code!)).status).toBe(400);
  });

  it("is not available for a malformed code", async () => {
    expect((await verify("a@example.test", "12ab56")).status).toBe(400);
  });
});

describe("POST /api/auth/logout", () => {
  it("ends the session and clears the cookie", async () => {
    const email = await newMember();
    const { code } = await requestCode(email);
    const signedIn = await routes.verify(post("/api/auth/verify", { email, code }));
    const cookie = signedIn.headers.get("set-cookie")!.split(";")[0];

    const { findSession } = await import("@/crm/auth/sessions");
    const token = cookie.split("=")[1];
    expect(await findSession(sql, token)).not.toBeNull();

    const out = await routes.logout(post("/api/auth/logout", {}, { cookie }));
    expect(out.status).toBe(200);
    expect(out.headers.get("set-cookie")).toMatch(/^rg_session=; .*Max-Age=0/);
    expect(await findSession(sql, token)).toBeNull();
  });
});
