import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { appDb, createAdmin, createMember, createOrg } from "@/test/helpers";
import type { AdminIdentity } from "../admin/audit";
import { balance, opening } from "../ledger";
import { deleteOwnAccount } from "../members/delete";
import { PLACEHOLDER_TIERS, benefitId, Tiers, type Tier } from "../tiers";
import { saveTiers } from "../tiers/store";
import { giveBenefit, memberBenefits } from "./benefits";
import { cardSize, listRewards, saveReward } from "./catalog";
import { cancelCode, liveCode, markUsed, normalizeCode, openCode, redeemAtCounter, settleCodes, type PromoIssuer } from "./codes";

const db = appDb();
afterAll(() => db.end());

const NOW = new Date("2026-12-23T05:00:00Z");
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

async function setup(opts: { stamps?: number; confirmed?: boolean; promoId?: number | null } = {}) {
  const orgId = await createOrg(db);
  const owner = await createAdmin(db, orgId, { role: "owner" });
  const admin: AdminIdentity = { id: owner.id, orgId, name: "Owner", role: "owner" };
  const memberId = await createMember(db, orgId);
  const who = { orgId, memberId };
  if (opts.confirmed ?? true) await db`update members set phone_verified_at = now() where id = ${memberId}`;
  if (opts.stamps !== 0) await opening(db, { ...who, ref: "start", stamps: opts.stamps ?? 25 });
  const rewardId = (await saveReward(db, admin, {
    name: "Free drink",
    stampCost: 10,
    runchisePromoId: opts.promoId ?? null,
    active: true,
  }))!;
  return { orgId, admin, memberId, who, rewardId };
}

async function opened(result: Awaited<ReturnType<typeof openCode>>) {
  if (result.status !== "opened") throw new Error(`not opened: ${result.status}`);
  return result.code;
}

describe("reward codes", () => {
  it("accepts what a cashier types", () => {
    expect(normalizeCode(" rg-7k4q9m ")).toBe("RG-7K4Q9M");
    expect(normalizeCode("7K4 Q9M")).toBe("RG-7K4Q9M");
    expect(normalizeCode("RGAB23")).toBe("RG-RGAB23");
    expect(normalizeCode("RG-7K4Q90")).toBeNull();
    expect(normalizeCode("7K4Q9")).toBeNull();
  });

  it("holds the stamps, and one code at a time", async () => {
    const { who, rewardId } = await setup();
    const code = await opened(await openCode(db, who, rewardId, { now: NOW }));
    expect(code).toMatchObject({ rewardName: "Free drink", stampCost: 10, method: "counter", status: "open" });
    expect(await balance(db, who)).toBe(15);
    expect((await openCode(db, who, rewardId, { now: NOW })).status).toBe("already_open");
  });

  it("refuses without a confirmed number or enough stamps", async () => {
    const unconfirmed = await setup({ confirmed: false });
    expect((await openCode(db, unconfirmed.who, unconfirmed.rewardId)).status).toBe("not_confirmed");
    const poor = await setup({ stamps: 9 });
    expect((await openCode(db, poor.who, poor.rewardId)).status).toBe("not_enough");
    expect(await balance(db, poor.who)).toBe(9);
  });

  it("lets two simultaneous requests open only one code", async () => {
    const { who, rewardId } = await setup();
    const results = await Promise.all([openCode(db, who, rewardId), openCode(db, who, rewardId)]);
    expect(results.map((r) => r.status).sort()).toEqual(["already_open", "opened"]);
    expect(await balance(db, who)).toBe(15);
  });

  it("is used once, however often the cashier presses", async () => {
    const { who, admin, rewardId } = await setup();
    const { code } = await opened(await openCode(db, who, rewardId, { now: NOW }));
    const results = await Promise.all([
      redeemAtCounter(db, admin, code.toLowerCase(), later(1)),
      redeemAtCounter(db, admin, code, later(1)),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(["already_used", "redeemed"]);
    expect(await balance(db, who)).toBe(15);
    const [audit] = await db`select count(*)::int as n from audit_log where org_id = ${who.orgId} and action = 'reward.redeem'`;
    expect(audit.n).toBe(1);
  });

  it("gives the stamps back when it runs out or is cancelled", async () => {
    const { who, admin, rewardId } = await setup();
    const first = await opened(await openCode(db, who, rewardId, { now: NOW }));
    expect((await redeemAtCounter(db, admin, first.code, later(15))).status).toBe("expired");
    expect(await settleCodes(db, who.orgId, { now: later(15) })).toBe(1);
    expect(await settleCodes(db, who.orgId, { now: later(15) })).toBe(0);
    expect(await balance(db, who)).toBe(25);

    await opened(await openCode(db, who, rewardId, { now: later(16) }));
    expect(await cancelCode(db, who, { now: later(17) })).toBe("cancelled");
    expect(await cancelCode(db, who, { now: later(17) })).toBe("none");
    expect(await balance(db, who)).toBe(25);
  });

  it("opens a new code over an expired one without waiting for the worker", async () => {
    const { who, rewardId } = await setup();
    await openCode(db, who, rewardId, { now: NOW });
    expect((await openCode(db, who, rewardId, { now: later(20) })).status).toBe("opened");
    expect(await balance(db, who)).toBe(15);
  });

  it("releases the held stamps when the member deletes their account", async () => {
    const { who, rewardId } = await setup();
    await openCode(db, who, rewardId);
    await deleteOwnAccount(db, who);
    expect(await balance(db, who)).toBe(25);
    expect(await liveCode(db, who)).toBeNull();
  });

  describe("entered in Runchise", () => {
    function fakeIssuer() {
      const state = { down: false, usedSale: null as string | null, deactivated: [] as string[] };
      const issuer: PromoIssuer = {
        async create() {
          if (state.down) throw new Error("Runchise unreachable");
          return 555;
        },
        async deactivate(_promoId, code) {
          if (state.down) throw new Error("Runchise unreachable");
          state.deactivated.push(code);
        },
        async usedOn() {
          return state.usedSale;
        },
      };
      return { state, issuer };
    }
    async function promoSetup() {
      const s = await setup({ promoId: 77 });
      await db`update settings set redeem_method = 'runchise_promo' where org_id = ${s.orgId}`;
      return s;
    }

    it("never releases stamps while the code may still work", async () => {
      const { who, admin, rewardId } = await promoSetup();
      const { state, issuer } = fakeIssuer();
      const { code } = await opened(await openCode(db, who, rewardId, { issuer, now: NOW }));
      expect((await redeemAtCounter(db, admin, code, later(1))).status).toBe("use_in_pos");

      state.down = true;
      expect(await cancelCode(db, who, { issuer, now: later(2) })).toBe("waiting");
      await settleCodes(db, who.orgId, { issuer, now: later(30) });
      expect(await balance(db, who)).toBe(15);
      expect((await liveCode(db, who))?.status).toBe("expiring");

      state.down = false;
      expect(await settleCodes(db, who.orgId, { issuer, now: later(31) })).toBe(1);
      expect(state.deactivated).toEqual([code]);
      expect(await balance(db, who)).toBe(25);
    });

    it("counts a code used just before it expired", async () => {
      const { who, rewardId } = await promoSetup();
      const { state, issuer } = fakeIssuer();
      await openCode(db, who, rewardId, { issuer, now: NOW });
      state.usedSale = "sale-1";
      expect(await settleCodes(db, who.orgId, { issuer, now: later(20) })).toBe(0);
      expect(await balance(db, who)).toBe(15);
      expect(await liveCode(db, who)).toBeNull();
    });

    it("fails cleanly when Runchise can't create the code", async () => {
      const { who, rewardId } = await promoSetup();
      const { state, issuer } = fakeIssuer();
      state.down = true;
      expect((await openCode(db, who, rewardId, { issuer, now: NOW })).status).toBe("failed");
      // Creation may have reached Runchise, so the stamps wait until deactivation is confirmed.
      expect(await balance(db, who)).toBe(15);
      state.down = false;
      await settleCodes(db, who.orgId, { issuer, now: later(1) });
      expect(await balance(db, who)).toBe(25);
    });

    it("can be marked used from a sale", async () => {
      const { who, rewardId } = await promoSetup();
      const code = await opened(await openCode(db, who, rewardId, { issuer: fakeIssuer().issuer }));
      expect(await markUsed(db, who.orgId, code.id, "sale-9")).toBe(true);
      expect(await markUsed(db, who.orgId, code.id, "sale-9")).toBe(false);
    });
  });
});

describe("reward catalog", () => {
  it("sizes the card by the cheapest active reward", async () => {
    const orgId = await createOrg(db);
    const owner = await createAdmin(db, orgId, { role: "owner" });
    const admin: AdminIdentity = { id: owner.id, orgId, name: "Owner", role: "owner" };
    expect(await cardSize(db, orgId)).toBe(10);
    const id = (await saveReward(db, admin, { name: "Snack", stampCost: 6, runchisePromoId: null, active: true }))!;
    expect(await cardSize(db, orgId)).toBe(6);
    await saveReward(db, admin, { id, name: "Snack", stampCost: 6, runchisePromoId: null, active: false });
    expect(await cardSize(db, orgId)).toBe(10);
    expect(await listRewards(db, orgId, { activeOnly: true })).toEqual([]);
    const otherOrg = await createOrg(db);
    expect(await saveReward(db, { ...admin, orgId: otherOrg }, { id, name: "x", stampCost: 1, runchisePromoId: null, active: true })).toBeNull();
  });
});

describe("benefits", () => {
  const monthly = { id: "drink", text: "A drink", limit: "monthly" as const };
  const birthday = { id: "cake", text: "Cake", limit: "birthday_month" as const };
  const visit = { id: "shot", text: "Extra shot", limit: "every_visit" as const };
  const note = { id: "news", text: "Early news", limit: "info" as const };

  async function withBenefits() {
    const s = await setup({ stamps: 0 });
    const tiers: Tier[] = PLACEHOLDER_TIERS.map((t) => (t.id === "bronze" ? { ...t, benefits: [monthly, birthday, visit, note] } : t));
    await saveTiers(db, s.orgId, tiers);
    return s;
  }
  const states = async (who: { orgId: string; memberId: string }, now = NOW) =>
    Object.fromEntries((await memberBenefits(db, who, now)).benefits.map((b) => [b.id, b.state]));
  const give = (admin: AdminIdentity, memberId: string, id: string, now = NOW, requestId: string = randomUUID()) =>
    giveBenefit(db, admin, { memberId, benefitId: id, requestId }, now);

  it("reads levels saved as plain text", () => {
    const old = PLACEHOLDER_TIERS.map((t) => ({ ...t, benefits: ["Free refill"] }));
    expect(Tiers.parse(old)[0].benefits).toEqual([{ id: benefitId("info", "Free refill"), text: "Free refill", limit: "info" }]);
    expect(Tiers.safeParse(old.map((t) => ({ ...t, benefits: ["a", "A "] }))).success).toBe(false);
  });

  it("gives a monthly benefit once a month, by the outlet's clock", async () => {
    const { who, admin, memberId } = await withBenefits();
    expect(await give(admin, memberId, "drink")).toBe("given");
    expect(await give(admin, memberId, "drink")).toBe("already_used");
    expect((await states(who)).drink).toBe("used");
    // 31 December 17:00 UTC is already January in Makassar.
    expect((await states(who, new Date("2026-12-31T15:00:00Z"))).drink).toBe("used");
    expect((await states(who, new Date("2026-12-31T17:00:00Z"))).drink).toBe("available");
  });

  it("gives a birthday benefit only in the birthday month, once", async () => {
    const { who, admin, memberId } = await withBenefits();
    expect((await states(who)).cake).toBe("not_now");
    expect(await give(admin, memberId, "cake")).toBe("not_available");
    await db`update members set birth_month = 12, birth_day = 2 where id = ${memberId}`;
    expect(await give(admin, memberId, "cake")).toBe("given");
    expect(await give(admin, memberId, "cake")).toBe("already_used");
  });

  it("records each visit once per button press", async () => {
    const { admin, memberId } = await withBenefits();
    const press = randomUUID();
    expect(await give(admin, memberId, "shot", NOW, press)).toBe("given");
    expect(await give(admin, memberId, "shot", NOW, press)).toBe("already_done");
    expect(await give(admin, memberId, "shot")).toBe("given");
  });

  it("gives nothing for information lines, other levels or unconfirmed numbers", async () => {
    const { admin, memberId } = await withBenefits();
    expect(await give(admin, memberId, "news")).toBe("not_available");
    expect(await give(admin, memberId, "nonsense")).toBe("not_available");
    await db`update members set phone_verified_at = null where id = ${memberId}`;
    expect(await give(admin, memberId, "drink")).toBe("not_confirmed");
  });
});
