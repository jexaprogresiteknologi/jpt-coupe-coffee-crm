/** What a member may see and change about themselves. Email and phone are changed by an owner. */
import type { Db, Queryable } from "@/db/client";

type Who = { orgId: string; memberId: string };

export type Profile = {
  name: string;
  email: string;
  phone: string;
  birthMonth: number | null;
  birthDay: number | null;
  marketingEmailOk: boolean;
  marketingWaOk: boolean;
  joinedAt: Date;
};

export async function getProfile(db: Queryable, who: Who): Promise<Profile> {
  const [r] = await db`
    select name, email, phone_e164, birth_month, birth_day, marketing_email_ok, marketing_wa_ok, created_at
    from members where org_id = ${who.orgId} and id = ${who.memberId}`;
  return {
    name: r.name,
    email: r.email,
    phone: r.phone_e164,
    birthMonth: r.birth_month,
    birthDay: r.birth_day,
    marketingEmailOk: r.marketing_email_ok,
    marketingWaOk: r.marketing_wa_ok,
    joinedAt: r.created_at,
  };
}

/** A change to a marketing choice is recorded as its own consent event. */
export async function updateProfile(
  db: Queryable,
  who: Who,
  input: { name: string; marketingEmailOk: boolean; marketingWaOk: boolean },
): Promise<void> {
  await (db as Db).begin(async (tx) => {
    const [before] = await tx`
      select marketing_email_ok, marketing_wa_ok, consent_version from members
      where org_id = ${who.orgId} and id = ${who.memberId} and status = 'active' for update`;
    if (!before) return;
    await tx`
      update members set name = ${input.name}, marketing_email_ok = ${input.marketingEmailOk},
                         marketing_wa_ok = ${input.marketingWaOk}
      where org_id = ${who.orgId} and id = ${who.memberId}`;
    const changes = [
      ["marketing_email", before.marketing_email_ok, input.marketingEmailOk],
      ["marketing_wa", before.marketing_wa_ok, input.marketingWaOk],
    ] as const;
    for (const [kind, was, now] of changes) {
      if (was === now) continue;
      await tx`
        insert into consent_events (org_id, member_id, kind, granted, version, source)
        values (${who.orgId}, ${who.memberId}, ${kind}, ${now}, ${before.consent_version}, 'profile')`;
    }
  });
}
