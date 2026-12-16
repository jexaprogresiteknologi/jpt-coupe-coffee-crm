import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { adjust, balance, earn, expire, hold, LedgerError, opening, redeem, release, reverse } from "./index";
import { appDb, createMember, createOrg } from "@/test/helpers";

const db = appDb();
afterAll(() => db.end({ timeout: 5 }));

async function fresh() {
  const orgId = await createOrg(db);
  const memberId = await createMember(db, orgId);
  return { orgId, memberId };
}

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (err) {
    if (err instanceof LedgerError) return err.code;
    throw err;
  }
  return "ok";
}

const sumOfRows = async (who: { orgId: string; memberId: string }) =>
  (await db`select coalesce(sum(delta), 0)::int as s from stamp_ledger where org_id = ${who.orgId} and member_id = ${who.memberId}`)[0].s;
const count = async (who: { orgId: string; memberId: string }) =>
  (await db`select count(*)::int as n from stamp_ledger where org_id = ${who.orgId} and member_id = ${who.memberId}`)[0].n;

describe("earn", () => {
  it("posts once: the same sale twice gives one row", async () => {
    const w = await fresh();
    const a = await earn(db, { ...w, saleRef: "sale-1", stamps: 2 });
    const b = await earn(db, { ...w, saleRef: "sale-1", stamps: 2 });
    expect(a.status).toBe("created");
    expect(b.status).toBe("already_done");
    expect(b.entry.id).toBe(a.entry.id);
    expect(await count(w)).toBe(1);
    expect(await balance(db, w)).toBe(2);
  });

  it("rejects non-integer or non-positive stamps without writing", async () => {
    const w = await fresh();
    expect(await code(earn(db, { ...w, saleRef: "s", stamps: 1.5 }))).toBe("invalid");
    expect(await code(earn(db, { ...w, saleRef: "s", stamps: 0 }))).toBe("invalid");
    expect(await code(earn(db, { ...w, saleRef: "", stamps: 1 }))).toBe("invalid");
    expect(await count(w)).toBe(0);
  });

  it("refuses an unknown member", async () => {
    const { orgId } = await fresh();
    expect(await code(earn(db, { orgId, memberId: "00000000-0000-0000-0000-000000000000", saleRef: "s", stamps: 1 }))).toBe(
      "member_not_found",
    );
  });

  it("does not see a member of another organisation", async () => {
    const a = await fresh();
    const b = await fresh();
    expect(await code(earn(db, { orgId: b.orgId, memberId: a.memberId, saleRef: "s", stamps: 1 }))).toBe("member_not_found");
  });
});

describe("transactions", () => {
  it("joins a caller's transaction: a rollback removes the ledger write too", async () => {
    const w = await fresh();
    await expect(
      db.begin(async (tx) => {
        await earn(tx, { ...w, saleRef: "s1", stamps: 2 });
        expect(await balance(tx, w)).toBe(2);
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    expect(await balance(db, w)).toBe(0);
    await db.begin(async (tx) => {
      await earn(tx, { ...w, saleRef: "s1", stamps: 2 });
    });
    expect(await balance(db, w)).toBe(2);
  });
});

describe("reverse", () => {
  it("is refused for a sale that was never earned", async () => {
    const w = await fresh();
    expect(await code(reverse(db, { ...w, earnRef: "nope", stamps: "all" }))).toBe("unknown_earn");
    await earn(db, { ...w, saleRef: "other", stamps: 2 });
    expect(await code(reverse(db, { ...w, earnRef: "nope", stamps: 1 }))).toBe("unknown_earn");
    expect(await balance(db, w)).toBe(2);
  });

  it("takes back a whole void exactly once", async () => {
    const w = await fresh();
    await earn(db, { ...w, saleRef: "s1", stamps: 3 });
    const first = await reverse(db, { ...w, earnRef: "s1", stamps: "all" });
    const again = await reverse(db, { ...w, earnRef: "s1", stamps: "all" });
    expect(first.entry.delta).toBe(-3);
    expect(again.status).toBe("already_done");
    expect(await balance(db, w)).toBe(0);
  });

  it("handles partial refunds and never reverses more than was earned", async () => {
    const w = await fresh();
    await earn(db, { ...w, saleRef: "s1", stamps: 3 });
    await reverse(db, { ...w, earnRef: "s1", ref: "s1:refund:1", stamps: 1 });
    await reverse(db, { ...w, earnRef: "s1", ref: "s1:refund:2", stamps: 1 });
    expect(await code(reverse(db, { ...w, earnRef: "s1", ref: "s1:refund:3", stamps: 2 }))).toBe("over_reversal");
    await reverse(db, { ...w, earnRef: "s1", stamps: "all" }); // the last stamp
    expect(await balance(db, w)).toBe(0);
    expect(await code(reverse(db, { ...w, earnRef: "s1", ref: "s1:refund:4", stamps: "all" }))).toBe("over_reversal");
  });

  it("lets the balance go negative when the stamps were already spent", async () => {
    const w = await fresh();
    await earn(db, { ...w, saleRef: "s1", stamps: 10 });
    await hold(db, { ...w, codeId: "c1", stamps: 10 });
    await reverse(db, { ...w, earnRef: "s1", stamps: "all" });
    expect(await balance(db, w)).toBe(-10);
  });
});

describe("hold, release, redeem", () => {
  it("refuses a hold beyond the balance, and leaves no row", async () => {
    const w = await fresh();
    await earn(db, { ...w, saleRef: "s1", stamps: 9 });
    expect(await code(hold(db, { ...w, codeId: "c1", stamps: 10 }))).toBe("insufficient_balance");
    expect(await count(w)).toBe(1);
  });

  it("subtracts a hold from the balance and returns it on release", async () => {
    const w = await fresh();
    await earn(db, { ...w, saleRef: "s1", stamps: 10 });
    await hold(db, { ...w, codeId: "c1", stamps: 10 });
    expect(await balance(db, w)).toBe(0);
    expect(await code(hold(db, { ...w, codeId: "c2", stamps: 1 }))).toBe("insufficient_balance");
    const r = await release(db, { ...w, codeId: "c1" });
    expect(r.entry.delta).toBe(10);
    expect((await release(db, { ...w, codeId: "c1" })).status).toBe("already_done");
    expect(await balance(db, w)).toBe(10);
  });

  it("repeating a hold returns the first one even if the balance has since dropped", async () => {
    const w = await fresh();
    await earn(db, { ...w, saleRef: "s1", stamps: 10 });
    const first = await hold(db, { ...w, codeId: "c1", stamps: 10 });
    const second = await hold(db, { ...w, codeId: "c1", stamps: 10 });
    expect(second.status).toBe("already_done");
    expect(second.entry.id).toBe(first.entry.id);
    expect(await balance(db, w)).toBe(0);
  });

  it("redeem writes a zero row and closes the hold: no release afterwards", async () => {
    const w = await fresh();
    await earn(db, { ...w, saleRef: "s1", stamps: 10 });
    await hold(db, { ...w, codeId: "c1", stamps: 10 });
    const r = await redeem(db, { ...w, codeId: "c1", saleRef: "s2" });
    expect(r.entry.delta).toBe(0);
    expect(r.entry.detail).toMatchObject({ saleRef: "s2" });
    expect(await code(release(db, { ...w, codeId: "c1" }))).toBe("hold_closed");
    expect(await balance(db, w)).toBe(0);
  });

  it("does not redeem after a release, and knows nothing of unknown codes", async () => {
    const w = await fresh();
    await earn(db, { ...w, saleRef: "s1", stamps: 10 });
    await hold(db, { ...w, codeId: "c1", stamps: 10 });
    await release(db, { ...w, codeId: "c1" });
    expect(await code(redeem(db, { ...w, codeId: "c1", saleRef: "s2" }))).toBe("hold_closed");
    expect(await code(release(db, { ...w, codeId: "ghost" }))).toBe("unknown_hold");
    expect(await code(redeem(db, { ...w, codeId: "ghost", saleRef: "s2" }))).toBe("unknown_hold");
  });

  it("lets only one of two concurrent holds succeed", async () => {
    const w = await fresh();
    await earn(db, { ...w, saleRef: "s1", stamps: 10 });
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) => code(hold(db, { ...w, codeId: `race-${i}`, stamps: 10 }))),
    );
    expect(results.filter((r) => r === "ok")).toHaveLength(1);
    expect(results.filter((r) => r === "insufficient_balance")).toHaveLength(5);
    expect(await balance(db, w)).toBe(0);
  });

  it("holds for two members do not block each other's balances", async () => {
    const a = await fresh();
    const b = await fresh();
    await earn(db, { ...a, saleRef: "s", stamps: 10 });
    await earn(db, { ...b, saleRef: "s", stamps: 10 });
    const r = await Promise.all([hold(db, { ...a, codeId: "c", stamps: 10 }), hold(db, { ...b, codeId: "c", stamps: 10 })]);
    expect(r.map((x) => x.status)).toEqual(["created", "created"]);
  });
});

describe("adjust, expire, opening", () => {
  it("adjusts with a reason and the admin recorded, once per adjustment id", async () => {
    const w = await fresh();
    const adminUserId = "11111111-1111-1111-1111-111111111111";
    const a = await adjust(db, { ...w, adjustmentId: "adj-1", delta: 2, adminUserId, reason: "missed scan" });
    const b = await adjust(db, { ...w, adjustmentId: "adj-1", delta: 2, adminUserId, reason: "missed scan" });
    expect(a.entry.detail).toMatchObject({ adminUserId, reason: "missed scan" });
    expect(b.status).toBe("already_done");
    await adjust(db, { ...w, adjustmentId: "adj-2", delta: -1, adminUserId, reason: "wrong member" });
    expect(await balance(db, w)).toBe(1);
    expect(await code(adjust(db, { ...w, adjustmentId: "adj-3", delta: 1, adminUserId, reason: " " }))).toBe("invalid");
    expect(await code(adjust(db, { ...w, adjustmentId: "adj-4", delta: 0, adminUserId, reason: "x" }))).toBe("invalid");
  });

  it("expires only stamps the member has", async () => {
    const w = await fresh();
    await opening(db, { ...w, ref: "opening", stamps: 3 });
    expect(await code(expire(db, { ...w, ref: "e1", stamps: 4 }))).toBe("insufficient_balance");
    await expire(db, { ...w, ref: "e1", stamps: 3 });
    expect(await balance(db, w)).toBe(0);
  });
});

describe("invariants", () => {
  it("balance equals the sum of rows after 1,000 random operations", async () => {
    // Small deterministic PRNG so a failure can be reproduced.
    let seed = 20261216;
    const rnd = (n: number) => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed % n;
    };

    const org = await createOrg(db);
    const members = await Promise.all([1, 2, 3].map(() => createMember(db, org)));
    const model = new Map(members.map((m) => [m, { balance: 0, earns: new Map<string, { earned: number; reversed: number }>(), holds: new Map<string, { cost: number; state: "open" | "released" | "redeemed" }>() }]));

    for (let i = 0; i < 1000; i++) {
      const memberId = members[rnd(members.length)];
      const who = { orgId: org, memberId };
      const m = model.get(memberId)!;
      const pick = rnd(100);
      // Small id spaces on purpose, so repeats and conflicts are common.
      const sale = `sale-${rnd(8)}`;
      const codeId = `code-${rnd(5)}`;

      try {
        if (pick < 30) {
          const stamps = 1 + rnd(4);
          const r = await earn(db, { ...who, saleRef: sale, stamps });
          if (r.status === "created") {
            m.balance += stamps;
            m.earns.set(sale, { earned: stamps, reversed: 0 });
          }
        } else if (pick < 45) {
          const e = m.earns.get(sale);
          const stamps = 1 + rnd(3);
          const ref = `${sale}:refund:${rnd(4)}`;
          const r = await reverse(db, { ...who, earnRef: sale, ref, stamps });
          if (r.status === "created") {
            m.balance -= stamps;
            e!.reversed += stamps;
          }
        } else if (pick < 65) {
          const cost = 1 + rnd(6);
          const r = await hold(db, { ...who, codeId, stamps: cost });
          if (r.status === "created") {
            m.balance -= cost;
            m.holds.set(codeId, { cost, state: "open" });
          }
        } else if (pick < 80) {
          const r = await release(db, { ...who, codeId });
          if (r.status === "created") {
            const h = m.holds.get(codeId)!;
            m.balance += h.cost;
            h.state = "released";
          }
        } else if (pick < 88) {
          const r = await redeem(db, { ...who, codeId, saleRef: sale });
          if (r.status === "created") m.holds.get(codeId)!.state = "redeemed";
        } else if (pick < 96) {
          const delta = rnd(2) === 0 ? 1 + rnd(3) : -(1 + rnd(3));
          const r = await adjust(db, { ...who, adjustmentId: `adj-${i}`, delta, adminUserId: "u", reason: "test" });
          if (r.status === "created") m.balance += delta;
        } else {
          const stamps = 1 + rnd(3);
          const r = await expire(db, { ...who, ref: `exp-${rnd(6)}`, stamps });
          if (r.status === "created") m.balance -= stamps;
        }
      } catch (err) {
        // Refused operations must leave the model untouched.
        if (!(err instanceof LedgerError)) throw err;
      }

      if (i % 50 === 0) {
        for (const [id, mm] of model) {
          expect(await balance(db, { orgId: org, memberId: id })).toBe(mm.balance);
        }
      }
    }

    for (const [id, mm] of model) {
      const who = { orgId: org, memberId: id };
      expect(await balance(db, who)).toBe(mm.balance);
      expect(await sumOfRows(who)).toBe(mm.balance);
    }
    // No duplicate keys (the database enforces it; this proves the test exercised repeats).
    const dupes = await db`
      select 1 from stamp_ledger where org_id = ${org}
      group by org_id, source, source_ref, kind, member_id having count(*) > 1`;
    expect(dupes).toHaveLength(0);
    const [{ n }] = await db`select count(*)::int as n from stamp_ledger where org_id = ${org}`;
    expect(n).toBeGreaterThan(100);
  });
});

describe("module boundaries", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = path.join(dir, f);
      return statSync(p).isDirectory() ? files(p) : [p];
    });
  const src = path.resolve(__dirname, "../..");

  it("only src/crm/ledger writes ledger rows", () => {
    const offenders = files(src)
      .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
      .filter((f) => !f.includes(`${path.sep}crm${path.sep}ledger${path.sep}`))
      .filter((f) => /insert\s+into\s+stamp_ledger/i.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("src/crm imports no React or Next", () => {
    const offenders = files(path.join(src, "crm"))
      .filter((f) => f.endsWith(".ts") || f.endsWith(".tsx"))
      .filter((f) => !f.endsWith(".test.ts"))
      .filter((f) => /from\s+["'](react|next)(\/|["'])/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
