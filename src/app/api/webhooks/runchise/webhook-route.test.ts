import { afterAll, describe, expect, it, vi } from "vitest";

const after = vi.fn();
vi.mock("next/server", () => ({ after }));
afterAll(() => vi.unstubAllEnvs());

const SECRET = "s".repeat(32);
const call = async (token: string, body: unknown) => {
  const { POST } = await import("./[token]/route");
  const request = new Request("http://localhost/x", { method: "POST", body: JSON.stringify(body) });
  return POST(request, { params: Promise.resolve({ token }) });
};
const sale = { type: "sale_transaction", event: "void", data: { id: 55 } };

describe("Runchise webhook", () => {
  it("is absent without the secret", async () => {
    vi.stubEnv("RUNCHISE_WEBHOOK_TOKEN", "");
    expect((await call("", sale)).status).toBe(404);
    vi.stubEnv("RUNCHISE_WEBHOOK_TOKEN", "short");
    expect((await call("short", sale)).status).toBe(404);
    vi.stubEnv("RUNCHISE_WEBHOOK_TOKEN", SECRET);
    expect((await call("x".repeat(32), sale)).status).toBe(404);
    expect(after).not.toHaveBeenCalled();
  });

  it("acts only on sales, after answering", async () => {
    vi.stubEnv("RUNCHISE_WEBHOOK_TOKEN", SECRET);
    expect((await call(SECRET, { type: "product", data: { id: 1 } })).status).toBe(200);
    expect((await call(SECRET, { type: "sale_transaction", data: { id: "../x" } })).status).toBe(200);
    expect(after).not.toHaveBeenCalled();
    expect((await call(SECRET, sale)).status).toBe(200);
    expect(after).toHaveBeenCalledOnce();
  });
});
