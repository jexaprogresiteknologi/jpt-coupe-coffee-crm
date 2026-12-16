import { describe, expect, it } from "vitest";
import { normalizePhone } from "./phone";

describe("normalizePhone", () => {
  it.each([
    ["081234567890", "+6281234567890"],
    ["0812-3456-7890", "+6281234567890"],
    ["0812 3456 7890", "+6281234567890"],
    ["81234567890", "+6281234567890"],
    ["+6281234567890", "+6281234567890"],
    ["+62 812-3456-7890", "+6281234567890"],
    ["6281234567890", "+6281234567890"],
    ["006281234567890", "+6281234567890"],
    ["+62 (0)812 3456 7890", "+6281234567890"],
    ["  0812.3456.7890 ", "+6281234567890"],
    ["085212345678", "+6285212345678"],
  ])("accepts %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each([
    "",
    "abc",
    "0812",
    "12345678",
    "0212345678", // landline
    "+14155550123", // other country
    "+6581234567",
    "0812 3456 7890 1234 5",
    "0812-abcd",
    "08123456789012345",
  ])("rejects %s", (input) => {
    expect(normalizePhone(input)).toBeNull();
  });

  it("is idempotent on its own output", () => {
    const once = normalizePhone("0812-3456-7890")!;
    expect(normalizePhone(once)).toBe(once);
  });
});
