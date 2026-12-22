/**
 * Runchise sends money and quantities as decimal strings ("25000.0"). This is the only place they
 * become integers (CLAUDE.md). No floating-point arithmetic: the digits are read as text, and a
 * fraction is rounded half away from zero.
 */
export function decimalToInt(value: string | number): number {
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(String(value).trim());
  if (!match) throw new Error("Runchise sent a value that is not a decimal number");
  const [, minus, whole, fraction] = match;
  const result = Number(whole) + (fraction && fraction[0] >= "5" ? 1 : 0);
  if (!Number.isSafeInteger(result)) throw new Error("Runchise sent a number that is too large");
  return minus && result !== 0 ? -result : result;
}
