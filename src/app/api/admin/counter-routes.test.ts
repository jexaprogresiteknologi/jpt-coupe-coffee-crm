import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createSession } from "@/crm/auth/sessions";
import { TEST_APP_URL } from "@/test/env";
import { appDb, createAdmin, createMember, createOrg } from "@/test/helpers";

vi.stubEnv("DATABASE_URL", TEST_APP_URL);

const sql = appDb();
type Post = (request: Request) => Promise<Response>;
type PostById = (request: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
let orgId: string;
let routes: { lookup: Post; redeem: Post; benefit: Post; rewards: Post; users: Post; reward: Post; confirm: PostById; release: PostById };

beforeAll(async () => {
  orgId = await createOrg(sql);
  routes = {
    lookup: (await import("./counter/lookup/route")).POST,
    redeem: (await import("./counter/redeem/route")).POST,
    benefit: (await import("./counter/benefit/route")).POST,
    rewards: (await import("./rewards/route")).POST,
    users: (await import("./users/route")).POST,
    reward: (await import("../member/reward/route")).POST,
    confirm: (await import("./members/[id]/confirm-phone/route")).POST,
    release: (await import("./members/[id]/release/route")).POST,
  };
});
afterAll(() => sql.end({ timeout: 5 }));

async function cookie(role: "owner" | "staff" | "cashier" | "member", id?: string) {
  const subjectType = role === "member" ? "member" : "admin";
  const subjectId = id ?? (await createAdmin(sql, orgId, { role: role as "owner" })).id;
  const { token } = await createSession(sql, { orgId, subjectType, subjectId });
  return `${subjectType === "admin" ? "rg_admin" : "rg_session"}=${token}`;
}
const post = (body: unknown, cookieHeader = "") =>
  new Request("http://localhost:3000/x", {
    method: "POST",
    headers: { "content-type": "application/json", host: "localhost:3000", cookie: cookieHeader },
    body: JSON.stringify(body),
  });
const at = (id: string) => ({ params: Promise.resolve({ id }) });

describe("counter routes", () => {
  it("are open to a cashier, but not to a member or a stranger", async () => {
    const memberId = await createMember(sql, orgId, { phone: "+6281200000001" });
    const member = await cookie("member", memberId);
    for (const route of [routes.lookup, routes.redeem, routes.benefit]) {
      expect((await route(post({}))).status).toBe(401);
      expect((await route(post({}, member))).status).toBe(401);
    }
    const cashier = await cookie("cashier");
    expect((await routes.lookup(post({ query: "081200000001" }, cashier))).status).toBe(200);
    expect((await routes.redeem(post({ code: "RG-AAAAAA" }, cashier))).status).toBe(409);
    expect((await routes.confirm(post({}, cashier), at(memberId))).status).toBe(200);
  });

  it("keep rewards, accounts and deletion for the owner", async () => {
    const memberId = await createMember(sql, orgId);
    const reward = { name: "Drink", stampCost: 5, runchisePromoId: null, active: true };
    for (const role of ["cashier", "staff"] as const) {
      const session = await cookie(role);
      expect((await routes.rewards(post(reward, session))).status).toBe(403);
      expect((await routes.users(post({ name: "X", email: "x@example.test", role: "owner" }, session))).status).toBe(403);
      expect((await routes.release(post({}, session), at(memberId))).status).toBe(403);
    }
    expect((await routes.rewards(post(reward, await cookie("owner")))).status).toBe(200);
  });

  it("let a member redeem only for themselves", async () => {
    expect((await routes.reward(post({ action: "cancel" }))).status).toBe(401);
    expect((await routes.reward(post({ action: "cancel" }, await cookie("owner")))).status).toBe(401);
  });
});
