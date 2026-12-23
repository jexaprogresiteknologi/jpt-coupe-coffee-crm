/**
 * Member registration: an emailed code proves the address, then the member row is created.
 * Linking to the POS customer is a separate step (docs/crm/03-runchise-integration.md); a new member
 * starts unlinked (`runchise_customer_id` null) and the card says so until the link exists.
 */
import type { Db } from "@/db/client";
import { consumeLoginCode, issueLoginCode, verifyLoginCode } from "../auth/codes";
import { createSession } from "../auth/sessions";
import { normalizeEmail } from "./index";

export type RegistrationInput = {
  orgId: string;
  email: string;
  code: string;
  name: string;
  /** Already normalised to E.164. */
  phoneE164: string;
  birthMonth?: number | null;
  birthDay?: number | null;
  marketingEmailOk: boolean;
  marketingWaOk: boolean;
  /** Which version of the terms and privacy notice the member accepted. */
  consentVersion: string;
  userAgent?: string | null;
};

export type RegistrationResult =
  | { status: "created"; memberId: string; token: string; maxAgeSeconds: number }
  | { status: "invalid_code" | "email_taken" | "phone_taken" };

/**
 * A code for any address, member or not, so the answer never says who is registered. (Someone who
 * already is a member can use it to sign in instead; registering with it is refused.)
 */
export function requestRegistrationCode(db: Db, input: { orgId: string; email: string }): Promise<string> {
  return issueLoginCode(db, { orgId: input.orgId, email: input.email, purpose: "member" });
}

function constraintOf(err: unknown): string | undefined {
  return (err as { constraint_name?: string }).constraint_name;
}

export async function registerMember(db: Db, input: RegistrationInput): Promise<RegistrationResult> {
  const email = normalizeEmail(input.email);
  const target = { orgId: input.orgId, email, purpose: "member" as const, code: input.code };

  // Prove the address first. The code is only spent once the member exists, so a visitor who mistyped
  // their phone number can fix it and go on without asking for another code.
  const codeId = await verifyLoginCode(db, target);
  if (!codeId) return { status: "invalid_code" };

  const taken = await db`
    select (email = ${email}) as by_email from members
    where org_id = ${input.orgId} and status <> 'deleted' and (email = ${email} or phone_e164 = ${input.phoneE164})
    order by (email = ${email}) desc limit 1`;
  if (taken.length > 0) return { status: taken[0].by_email ? "email_taken" : "phone_taken" };

  try {
    return await db.begin(async (tx) => {
      if (!(await consumeLoginCode(tx, codeId))) return { status: "invalid_code" } as const;
      const [member] = await tx`
        insert into members (org_id, name, email, phone_e164, birth_month, birth_day,
                             marketing_email_ok, marketing_wa_ok, consent_version)
        values (${input.orgId}, ${input.name}, ${email}, ${input.phoneE164}, ${input.birthMonth ?? null},
                ${input.birthDay ?? null}, ${input.marketingEmailOk}, ${input.marketingWaOk}, ${input.consentVersion})
        returning id`;
      await tx`
        insert into consent_events (org_id, member_id, kind, granted, version, source)
        values (${input.orgId}, ${member.id}, 'terms', true, ${input.consentVersion}, 'join'),
               (${input.orgId}, ${member.id}, 'marketing_email', ${input.marketingEmailOk}, ${input.consentVersion}, 'join'),
               (${input.orgId}, ${member.id}, 'marketing_wa', ${input.marketingWaOk}, ${input.consentVersion}, 'join')`;
      const session = await createSession(tx as unknown as Db, {
        orgId: input.orgId,
        subjectType: "member",
        subjectId: member.id,
        userAgent: input.userAgent,
      });
      return { status: "created", memberId: member.id as string, ...session } as const;
    });
  } catch (err) {
    // Two registrations racing for the same address or number: the database has the last word.
    const constraint = constraintOf(err);
    if (constraint === "members_email_key") return { status: "email_taken" };
    if (constraint === "members_phone_key") return { status: "phone_taken" };
    throw err;
  }
}
