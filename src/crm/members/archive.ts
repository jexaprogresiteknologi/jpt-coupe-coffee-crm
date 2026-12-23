/** Deletes a member and, when asked, deactivates their Runchise customer too. */
import type { Db } from "@/db/client";
import type { AdminIdentity } from "../admin/audit";
import { errorText, log } from "../log";
import { raiseProblem } from "../problems";
import type { Runchise } from "../runchise";
import { deleteMember } from "./delete";

export async function deleteAndArchive(
  db: Db,
  admin: AdminIdentity,
  memberId: string,
  runchise: Runchise | null,
): Promise<boolean> {
  const [member] = await db`
    select runchise_customer_id::text as customer from members where org_id = ${admin.orgId} and id = ${memberId}`;
  if (!(await deleteMember(db, admin, memberId, "request"))) return false;
  if (!member?.customer) return true;
  const customerId = Number(member.customer);
  try {
    if (!runchise) throw new Error("Runchise is switched off");
    await runchise.api.archiveCustomer(runchise.locationId, customerId);
  } catch (err) {
    log.warn("customer not deactivated", { member: memberId, error: errorText(err) });
    await raiseProblem(db, { orgId: admin.orgId, kind: "runchise_archive_failed", ref: memberId, detail: { customerId } });
  }
  return true;
}
