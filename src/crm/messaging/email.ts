/**
 * Sends one email through Resend. Env: RESEND_API_KEY, RESEND_FROM, optional RESEND_REPLY_TO.
 * Returns whether Resend accepted it. Logs the outcome without addresses or content.
 */
import { errorText, log } from "../log";

const RESEND = "https://api.resend.com";

export type EmailMessage = { to: string; subject: string; html: string };

export async function sendEmail(message: EmailMessage): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  if (!key || !from) {
    log.warn("email not sent: RESEND_API_KEY or RESEND_FROM is not set");
    return false;
  }
  const replyTo = process.env.RESEND_REPLY_TO;
  try {
    const res = await fetch(`${RESEND}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) log.error("email rejected by provider", { status: res.status });
    return res.ok;
  } catch (err) {
    log.error("email send failed", { error: errorText(err) });
    return false;
  }
}
