import { afterAll, describe, expect, it } from "vitest";
import { appDb, createMember, createOrg } from "@/test/helpers";
import { counterMember, findMember } from "./counter";

const db = appDb();
afterAll(() => db.end());

describe("counter lookup", () => {
  it("finds by member number or phone, within the org only", async () => {
    const orgId = await createOrg(db);
    const other = await createOrg(db);
    const id = await createMember(db, orgId, { phone: "+6281234567890" });
    for (const query of ["1", "#1", "0812-3456-7890", "+62 812 3456 7890"]) {
      expect(await findMember(db, orgId, query)).toBe(id);
    }
    expect(await findMember(db, other, "1")).toBeNull();
    expect(await findMember(db, orgId, "2")).toBeNull();
    expect(await findMember(db, orgId, "someone")).toBeNull();
    expect(await counterMember(db, other, id)).toBeNull();
  });

  it("shows the whole number only while it needs confirming", async () => {
    const orgId = await createOrg(db);
    const id = await createMember(db, orgId, { phone: "+6281234567891" });
    expect(await counterMember(db, orgId, id)).toMatchObject({ confirmed: false, phone: "+6281234567891" });
    expect((await counterMember(db, orgId, id))!.checkCode).toHaveLength(5);
    await db`update members set phone_verified_at = now() where id = ${id}`;
    expect(await counterMember(db, orgId, id)).toMatchObject({ confirmed: true, phone: "…7891", checkCode: null });
  });
});
