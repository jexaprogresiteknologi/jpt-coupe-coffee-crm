/**
 * Phone numbers are stored as E.164 (`+62…`). Only Indonesian mobile numbers are accepted in v1.
 *
 * What Runchise stores and searches is a separate question (spike S-03); converting to that form is
 * the job of a single function in this module once the spike answers it.
 */
export function normalizePhone(input: string): string | null {
  if (typeof input !== "string") return null;
  let digits = input.trim();
  if (!/^\+?[\d\s\-().]+$/.test(digits)) return null;
  const plus = digits.startsWith("+");
  digits = digits.replace(/\D/g, "");

  if (plus || digits.startsWith("00")) {
    if (digits.startsWith("00")) digits = digits.slice(2);
    if (!digits.startsWith("62")) return null; // other countries: not supported yet
    digits = digits.slice(2);
  } else if (digits.startsWith("62") && digits.length >= 11) {
    digits = digits.slice(2); // "62812…" typed without the plus
  } else if (digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  if (digits.startsWith("0")) digits = digits.slice(1); // "+62 0812…"

  // Mobile numbers start with 8; 9 to 12 digits after the country code.
  if (!/^8\d{8,11}$/.test(digits)) return null;
  return `+62${digits}`;
}

/**
 * The ways a number might be stored in Runchise, tried in turn when searching. Which one the live
 * account uses is spike S-03; matches are always confirmed by comparing in E.164.
 */
export function runchiseSearchForms(e164: string): string[] {
  const national = e164.replace(/^\+62/, "");
  return [`0${national}`, national, e164];
}

/** The form sent when creating a customer, next to country code 62. Unverified (S-03). */
export function toRunchisePhone(e164: string): string {
  return e164.replace(/^\+62/, "");
}
