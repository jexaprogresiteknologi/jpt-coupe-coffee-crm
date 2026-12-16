/** Sign-in code email. Brand text comes in from the caller; this file names no client. */
export type Brand = { name: string; program: string; siteUrl: string };

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function loginCodeEmail(input: { code: string; minutes: number; brand: Brand }) {
  const { code, minutes, brand } = input;
  return {
    subject: `Your ${brand.name} sign-in code`,
    html: `<!doctype html>
<html><body style="margin:0;background:#f3f0ea;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;color:#1d1b19">
  <table role="presentation" width="100%" style="max-width:480px;margin:0 auto"><tr><td style="background:#e8e3da;padding:40px 32px">
    <p style="margin:0 0 24px;font:12px monospace;letter-spacing:0.1em;color:#8a8172">${escapeHtml(brand.program.toUpperCase())}</p>
    <h1 style="margin:0 0 16px;font:400 28px Georgia,serif;line-height:1.1">Your sign-in code</h1>
    <p style="margin:0 0 24px;font:700 36px monospace;letter-spacing:0.25em">${escapeHtml(code)}</p>
    <p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:#4a443b">Enter it on ${escapeHtml(brand.name)} within ${minutes} minutes. It works once.</p>
    <p style="margin:0;font-size:14px;line-height:1.55;color:#8a8172">Didn't ask for this? You can ignore this email; nobody can sign in without the code.</p>
  </td></tr></table>
</body></html>`,
  };
}
