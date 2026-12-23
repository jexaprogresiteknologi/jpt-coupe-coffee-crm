/** Code that confirms a member wants their account deleted. Brand text comes in from the caller. */
import { loginCodeEmail, type Brand } from "./login-code";

export function deleteCodeEmail(input: { code: string; minutes: number; brand: Brand }) {
  const { html } = loginCodeEmail(input);
  return {
    subject: `Confirm deleting your ${input.brand.name} account`,
    html: html
      .replace("Your sign-in code", "Delete your account")
      .replace(/Enter it on [^<]*/, `Enter it to delete your account. This cannot be undone. The code works once, for ${input.minutes} minutes.`)
      .replace(/Didn't ask for this\?[^<]*/, "Didn't ask for this? Ignore this email and nothing changes."),
  };
}
