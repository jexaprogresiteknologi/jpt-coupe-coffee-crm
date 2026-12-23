/** Sends a code email and remembers whether it went out, so a broken mail setup shows in the admin. */
import type { Db } from "@/db/client";
import { recordRun } from "../sync/runs";
import { sendEmail, type EmailMessage } from "./email";

export const SIGN_IN_EMAIL_JOB = "sign-in-email";

export async function sendSignInEmail(db: Db, orgId: string, message: EmailMessage): Promise<void> {
  await recordRun(db, orgId, SIGN_IN_EMAIL_JOB, async () => {
    if (!(await sendEmail(message))) throw new Error("the email provider did not accept it");
  }).catch(() => {}); // recorded; the caller has already answered the visitor
}
