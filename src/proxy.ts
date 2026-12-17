/**
 * Optimistic gate for /admin and /member: no session cookie, no page, just a redirect to the matching
 * sign-in screen. It only looks for the cookie. The real check (session in the database, active
 * account, role) happens in the pages themselves through requireAdmin() and requireMember(), because
 * a cookie can be forged or stale.
 */
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC = new Set(["/admin/login", "/member/login", "/member/join"]);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC.has(pathname)) return NextResponse.next();

  const admin = pathname === "/admin" || pathname.startsWith("/admin/");
  const cookie = admin ? "rg_admin" : "rg_session";
  if (!request.cookies.has(cookie)) {
    return NextResponse.redirect(new URL(admin ? "/admin/login" : "/member/login", request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*", "/member", "/member/:path*"] };
