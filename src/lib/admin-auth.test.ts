import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { TEST_APP_URL } from "@/test/env";
import { appDb, createAdmin, createMember, createOrg } from "@/test/helpers";

// The page-level gate, with Next's request APIs replaced by plain stand-ins.
let cookieValue: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "rg_admin" && cookieValue ? { value: cookieValue } : undefined) }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.stubEnv("DATABASE_URL", TEST_APP_URL);

const sql = appDb();
afterAll(() => sql.end({ timeout: 5 }));
beforeEach(() => {
  cookieValue = undefined;
});

async function tokenFor(subjectType: "admin" | "member", role: "owner" | "staff" = "staff") {
  const { createSession } = await import("@/crm/auth/sessions");
  const orgId = await createOrg(sql);
  const admin = await createAdmin(sql, orgId, { role });
  const subjectId = subjectType === "admin" ? admin.id : await createMember(sql, orgId);
  return { token: (await createSession(sql, { orgId, subjectType, subjectId })).token, adminId: admin.id };
}

// Each call needs its own import so React's per-request cache does not carry results between tests.
async function gate(required?: "owner" | "staff") {
  vi.resetModules();
  const { requireAdmin } = await import("./admin-auth");
  return requireAdmin(required);
}

describe("requireAdmin (what every /admin page calls)", () => {
  it("sends visitors without a session to the sign-in page", async () => {
    await expect(gate()).rejects.toThrow("REDIRECT:/admin/login");
  });

  it("sends a signed-in member to the sign-in page: a member session cannot open /admin", async () => {
    const { token } = await tokenFor("member");
    cookieValue = token;
    await expect(gate()).rejects.toThrow("REDIRECT:/admin/login");
  });

  it("sends a forged or unknown token to the sign-in page", async () => {
    cookieValue = randomUUID();
    await expect(gate()).rejects.toThrow("REDIRECT:/admin/login");
  });

  it("lets staff into staff pages but not owner pages", async () => {
    const { token } = await tokenFor("admin", "staff");
    cookieValue = token;
    expect((await gate("staff")).role).toBe("staff");
    await expect(gate("owner")).rejects.toThrow("NOT_FOUND");
  });

  it("lets owners into everything", async () => {
    const { token } = await tokenFor("admin", "owner");
    cookieValue = token;
    expect((await gate("staff")).role).toBe("owner");
    expect((await gate("owner")).role).toBe("owner");
  });

  it("locks out an admin who was deactivated after signing in", async () => {
    const { token, adminId } = await tokenFor("admin", "owner");
    cookieValue = token;
    await sql`update admin_users set active = false where id = ${adminId}`;
    await expect(gate()).rejects.toThrow("REDIRECT:/admin/login");
  });
});
