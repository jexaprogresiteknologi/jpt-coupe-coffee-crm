import { afterAll, describe, expect, it } from "vitest";
import { appDb, createAdmin, createOrg } from "@/test/helpers";
import { createSession, findSession } from "../auth/sessions";
import type { AdminIdentity } from "./audit";
import { hasRole } from "./guard";
import { addAdmin, updateAdmin } from "./users";

const db = appDb();
afterAll(() => db.end({ timeout: 5 }));

async function setup() {
  const orgId = await createOrg(db);
  const row = await createAdmin(db, orgId, { role: "owner" });
  return { orgId, owner: { id: row.id, orgId, name: "Owner", role: "owner" } as AdminIdentity };
}

describe("admin accounts", () => {
  it("adds staff and cashiers once per address", async () => {
    const { owner } = await setup();
    expect(await addAdmin(db, owner, { email: "New@example.test", name: "Kasir", role: "cashier" })).toBe("created");
    expect(await addAdmin(db, owner, { email: "new@example.test", name: "Kasir", role: "staff" })).toBe("exists");
  });

  it("always keeps one active owner", async () => {
    const { owner } = await setup();
    expect(await updateAdmin(db, owner, owner.id, { role: "staff" })).toBe("last_owner");
    expect(await updateAdmin(db, owner, owner.id, { active: false })).toBe("last_owner");
  });

  it("signs out an account that is switched off", async () => {
    const { orgId, owner } = await setup();
    const staff = await createAdmin(db, orgId);
    const session = await createSession(db, { orgId, subjectType: "admin", subjectId: staff.id });
    expect(await updateAdmin(db, owner, staff.id, { active: false })).toBe("done");
    expect(await findSession(db, session.token)).toBeNull();
  });

  it("ranks owner over staff over cashier", () => {
    expect(hasRole({ role: "cashier" }, "cashier")).toBe(true);
    expect(hasRole({ role: "cashier" }, "staff")).toBe(false);
    expect(hasRole({ role: "staff" }, "cashier")).toBe(true);
    expect(hasRole({ role: "staff" }, "owner")).toBe(false);
  });
});
