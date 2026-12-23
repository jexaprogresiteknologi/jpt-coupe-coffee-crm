import { describe, expect, it } from "vitest";
import { deleteCodeEmail } from "./delete-code";

describe("delete-code email", () => {
  it("says what the code does, not that it signs in", () => {
    const brand = { name: "Cafe", program: "Club", siteUrl: "https://example.test" };
    const { subject, html } = deleteCodeEmail({ code: "123456", minutes: 10, brand });
    expect(subject).toContain("deleting");
    expect(html).toContain("123456");
    expect(html).toContain("cannot be undone");
    expect(html).not.toContain("sign-in code");
    expect(html).not.toContain("sign in");
  });
});
