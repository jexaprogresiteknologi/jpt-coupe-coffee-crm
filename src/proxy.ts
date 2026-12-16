/**
 * Optimistic gate for /admin: no admin cookie, no page, just a redirect to the sign-in screen.
 * It only looks for the cookie. The real check (session in the database, active admin, role) happens
 * in the pages themselves through requireAdmin(), because a cookie can be forged or stale.
 */
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/admin/login") return NextResponse.next();
  if (!request.cookies.has("rg_admin")) {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*"] };
