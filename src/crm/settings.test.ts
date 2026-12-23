import { afterAll, describe, expect, it } from "vitest";
import { appDb, createAdmin, createOrg } from "@/test/helpers";
import type { AdminIdentity } from "./admin/audit";
import { listCategories } from "./runchise";
import { getSettings, saveSettings, Settings } from "./settings";

const db = appDb();
afterAll(() => db.end());

describe("settings", () => {
  it("starts with stamps off, and saves with an audit row", async () => {
    const orgId = await createOrg(db);
    const owner = await createAdmin(db, orgId, { role: "owner" });
    const admin: AdminIdentity = { id: owner.id, orgId, name: "Owner", role: "owner" };
    expect(await getSettings(db, orgId)).toEqual({
      earnRule: null,
      dailyStampCap: null,
      staffAdjustLimit: 5,
      codeLifetimeSeconds: 900,
      redeemMethod: "counter",
    });
    const next: Settings = {
      earnRule: { stampsPerDrink: 1, minUnitPrice: 15000, categoryIds: [12], maxPerBill: null },
      dailyStampCap: 8,
      staffAdjustLimit: 3,
      codeLifetimeSeconds: 600,
      redeemMethod: "counter",
    };
    await saveSettings(db, admin, next);
    expect(await getSettings(db, orgId)).toEqual(next);
    const [audit] = await db`select after from audit_log where org_id = ${orgId} and action = 'settings.update'`;
    expect(audit.after).toEqual(next);
  });

  it("refuses a rule with no categories", () => {
    const rule = { stampsPerDrink: 1, minUnitPrice: 0, categoryIds: [], maxPerBill: null };
    const rest = { dailyStampCap: null, staffAdjustLimit: 5, codeLifetimeSeconds: 900, redeemMethod: "counter" };
    expect(Settings.safeParse({ earnRule: rule, ...rest }).success).toBe(false);
  });

  it("reads categories from Runchise", async () => {
    const orgId = await createOrg(db);
    const answer = async () => new Response('{"product_categories":[{"id":12,"name":"Coffee","extra":1}]}');
    expect(await listCategories(db, orgId, { RUNCHISE_API_KEY: "k" }, answer)).toEqual({
      ok: true,
      categories: [{ id: 12, name: "Coffee" }],
    });
    expect((await listCategories(db, orgId, {}, answer)).ok).toBe(false);
  });
});
