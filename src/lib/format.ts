/** Display formats for money and dates. */

export const rupiah = (amount: number) => `Rp ${amount.toLocaleString("id-ID")}`;

export const date = (at: Date, timeZone: string) =>
  at.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone });

export const memberNumber = (n: number) => `Nº ${String(n).padStart(4, "0")}`;
