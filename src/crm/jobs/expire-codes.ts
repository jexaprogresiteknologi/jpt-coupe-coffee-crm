/** Gives stamps back for codes that ran out. Members' own pages also settle theirs on load. */
import { getOrgId } from "../org";
import { settleCodes } from "../rewards/codes";
import { promoIssuer } from "../rewards/pos";
import type { Job } from "./scheduler";

export const expireCodes: Job = {
  name: "expire-codes",
  everyMs: 60_000,
  async run({ db }) {
    const orgId = await getOrgId(db);
    if (orgId) await settleCodes(db, orgId, { issuer: await promoIssuer(db, orgId) });
  },
};
