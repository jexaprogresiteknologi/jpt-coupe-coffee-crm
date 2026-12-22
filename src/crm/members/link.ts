/**
 * Links a member to their Runchise customer (docs/crm/03-runchise-integration.md, "Linking"):
 * one active match by phone is linked, none creates a customer, several are left for staff.
 * Runchise failures throw; the member stays unlinked and the `link-members` job tries again.
 */
import type { Db } from "@/db/client";
import { raiseProblem } from "../problems";
import type { RunchiseCustomer } from "../runchise/api";
import type { Runchise } from "../runchise";
import { normalizePhone, runchiseSearchForms, toRunchisePhone } from "./phone";

export type LinkResult = "linked" | "created" | "already_linked" | "needs_staff" | "busy" | "skipped";

function samePhone(customer: RunchiseCustomer, e164: string): boolean {
  const country = customer.phone_number_country_code;
  if (country != null && String(country).replace("+", "") !== "62") return false;
  return normalizePhone(customer.phone_number ?? "") === e164;
}

export async function linkMember(
  db: Db,
  runchise: Runchise,
  who: { orgId: string; memberId: string },
): Promise<LinkResult> {
  return db.begin(async (tx) => {
    // Registration and the retry job may arrive together; two of them would create two customers.
    const [lock] = await tx`select pg_try_advisory_xact_lock(hashtext(${"link:" + who.memberId})) as locked`;
    if (!lock.locked) return "busy" as const;

    const [member] = await tx`
      select name, email, phone_e164, runchise_customer_id from members
      where org_id = ${who.orgId} and id = ${who.memberId} and status = 'active'`;
    if (!member) return "skipped" as const;
    if (member.runchise_customer_id) return "already_linked" as const;

    let matches: RunchiseCustomer[] = [];
    for (const form of runchiseSearchForms(member.phone_e164)) {
      const found = await runchise.api.findCustomersByPhone(form);
      // Compared here as well: the search may match more loosely than we want.
      matches = found.filter((c) => (c.status ?? "active") === "active" && samePhone(c, member.phone_e164));
      if (matches.length > 0) break;
    }
    if (matches.length > 1) {
      await raiseProblem(tx, {
        orgId: who.orgId,
        kind: "duplicate_runchise_customer",
        ref: who.memberId,
        detail: { customerIds: matches.map((c) => c.id) },
      });
      return "needs_staff" as const;
    }

    let customerId = matches[0]?.id;
    const created = customerId === undefined;
    if (customerId === undefined) {
      customerId = (
        await runchise.api.createCustomer(runchise.locationId, {
          name: member.name,
          email: member.email,
          phoneNumber: toRunchisePhone(member.phone_e164),
        })
      ).id;
    }

    const [other] = await tx`
      select id from members where org_id = ${who.orgId} and runchise_customer_id = ${customerId}`;
    if (other) {
      await raiseProblem(tx, {
        orgId: who.orgId,
        kind: "runchise_customer_taken",
        ref: who.memberId,
        detail: { customerId, otherMemberId: other.id },
      });
      return "needs_staff" as const;
    }
    await tx`
      update members set runchise_customer_id = ${customerId}
      where org_id = ${who.orgId} and id = ${who.memberId}`;
    return created ? ("created" as const) : ("linked" as const);
  });
}

/** Members still waiting for a link, leaving out those waiting for a person. Random order, so one that
 * keeps failing cannot hold up the rest. */
export async function unlinkedMembers(db: Db, orgId: string, limit = 10): Promise<string[]> {
  const rows = await db`
    select m.id from members m
    where m.org_id = ${orgId} and m.status = 'active' and m.runchise_customer_id is null
      and not exists (
        select 1 from sync_problems p
        where p.org_id = m.org_id and p.ref = m.id::text and p.resolved_at is null
          and p.kind in ('duplicate_runchise_customer', 'runchise_customer_taken'))
    order by random() limit ${limit}`;
  return rows.map((r) => r.id as string);
}
