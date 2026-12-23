/** Account notices by email. Brand text comes in from the caller; this file names no client. */
import type { Brand } from "./login-code";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function frame(brand: Brand, title: string, lines: string[], unsubscribeUrl?: string) {
  const text = (line: string) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:#4a443b">${escapeHtml(line)}</p>`;
  return {
    subject: `${title} · ${brand.name}`,
    html: `<!doctype html>
<html><body style="margin:0;background:#f3f0ea;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;color:#1d1b19">
  <table role="presentation" width="100%" style="max-width:480px;margin:0 auto"><tr><td style="background:#e8e3da;padding:40px 32px">
    <p style="margin:0 0 24px;font:12px monospace;letter-spacing:0.1em;color:#8a8172">${escapeHtml(brand.program.toUpperCase())}</p>
    <h1 style="margin:0 0 16px;font:400 28px Georgia,serif;line-height:1.1">${escapeHtml(title)}</h1>
    ${lines.map(text).join("\n    ")}
    <p style="margin:24px 0 0"><a href="${escapeHtml(`${brand.siteUrl}/member`)}" style="color:#4e3220">Open your card</a></p>${
      unsubscribeUrl
        ? `\n    <p style="margin:24px 0 0;font-size:13px;color:#8a8172"><a href="${escapeHtml(unsubscribeUrl)}" style="color:#8a8172">Stop these emails</a></p>`
        : ""
    }
  </td></tr></table>
</body></html>`,
  };
}

const stampWord = (n: number) => (n === 1 ? "1 stamp" : `${n} stamps`);

export const notices = {
  welcome: (brand: Brand, d: { firstName: string }) =>
    frame(brand, "Welcome", [
      `Hi ${d.firstName}, you're in ${brand.program}.`,
      "Send us your confirmation code from your card page, then give your number at the counter.",
    ]),
  stampsAdded: (brand: Brand, d: { added: number; balance: number; reward: string | null }) =>
    frame(brand, `${stampWord(d.added)} added`, [
      `You now have ${stampWord(d.balance)}.`,
      ...(d.reward ? [`That is enough for: ${d.reward}.`] : []),
    ]),
  rewardUsed: (brand: Brand, d: { reward: string; stamps: number }) =>
    frame(brand, "Reward used", [`You swapped ${stampWord(d.stamps)} for: ${d.reward}. Enjoy.`]),
  codeExpired: (brand: Brand, d: { reward: string; stamps: number }) =>
    frame(brand, "Your stamps are back", [`Your code for ${d.reward} wasn't used, so ${stampWord(d.stamps)} went back on your card.`]),
  levelUp: (brand: Brand, d: { level: string }) =>
    frame(brand, `You reached ${d.level}`, [`Your ${d.level} benefits are on your card page.`]),
  levelDropping: (brand: Brand, d: { level: string; lower: string; unsubscribeUrl: string }) =>
    frame(
      brand,
      `Keep your ${d.level} level`,
      [`Levels follow the last 12 months. Without another visit, yours moves to ${d.lower} within two weeks.`],
      d.unsubscribeUrl,
    ),
};
