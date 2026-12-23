/** Shared bits of the sign-in and join forms. */

export const authField =
  "min-h-11 w-full rounded-md border border-rule bg-paper px-3 py-3 text-base text-ink outline-none focus:border-walnut";

export type PostResult = { ok: boolean; status: number; error: string; field?: string; reason?: string; data?: unknown };

export async function postJson(path: string, body: object): Promise<PostResult> {
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; field?: string; reason?: string };
    return {
      ok: res.ok,
      status: res.status,
      error: data.error ?? "Something went wrong. Please try again.",
      field: data.field,
      reason: data.reason,
      data,
    };
  } catch {
    return { ok: false, status: 0, error: "Can't reach the server. Check your connection and try again." };
  }
}
