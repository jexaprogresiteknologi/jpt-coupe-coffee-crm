/** Small helpers shared by route handlers. */

export function json(body: object, status = 200, headers?: HeadersInit) {
  const h = new Headers(headers);
  h.set("Cache-Control", "no-store");
  return Response.json(body, { status, headers: h });
}

/** Behind the Cloudflare tunnel the visitor's address is in CF-Connecting-IP (see the waitlist route). */
export function clientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

/**
 * Rejects cross-site form posts: if the browser sent an Origin, it must match the host being called.
 * (SameSite=Lax on the session cookie is the first line; this is the second.)
 */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function sessionCookie(name: string, value: string, maxAgeSeconds: number): string {
  return serialize(name, value, maxAgeSeconds);
}

export function clearedCookie(name: string): string {
  return serialize(name, "", 0);
}

function serialize(name: string, value: string, maxAge: number): string {
  const parts = [`${name}=${value}`, "Path=/", `Max-Age=${maxAge}`, "HttpOnly", "SameSite=Lax"];
  // Browsers drop Secure cookies on plain-http localhost, so development is the one exception.
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  return parts.join("; ");
}

export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return undefined;
}
