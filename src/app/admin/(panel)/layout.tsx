import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { hasRole } from "@/crm/admin/guard";
import { requireAdmin } from "@/lib/admin-auth";
import { SignOutButton } from "./SignOutButton";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
};
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

/** The shell: navigation filtered by role. Later tasks add Rewards, Problems, Reports, Settings. */
const NAV = [
  { href: "/admin", label: "Overview", role: "staff" },
  { href: "/admin/members", label: "Members", role: "staff" },
  { href: "/admin/levels", label: "Levels", role: "owner" },
  { href: "/admin/users", label: "Admin users", role: "owner" },
  { href: "/admin/audit", label: "Audit log", role: "owner" },
] as const;

export default function AdminLayout({ children }: { children: ReactNode }) {
  // The session is read at request time, so everything that needs it streams in behind Suspense
  // (docs: guides/authentication-with-cache-components). With Cache Components the static shell is
  // sent first, so a redirect or notFound() raised inside is applied by the browser and the HTTP
  // status stays 200. No admin data is in the shell. A visitor with no admin cookie never gets this
  // far: src/proxy.ts answers with a real 307 before anything renders.
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted">Loading…</p>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 px-6 py-6 md:flex-row">
      <aside className="flex shrink-0 flex-col gap-6 md:w-52">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-muted">The Regulars</p>
          <p className="mt-1 font-serif text-2xl text-ink">Admin</p>
        </div>
        <nav aria-label="Admin" className="flex flex-row gap-4 md:flex-col md:gap-2">
          {NAV.filter((item) => hasRole(admin, item.role)).map((item) => (
            <Link key={item.href} href={item.href} className="py-2 text-base text-body">
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-1 text-sm text-body">
          <span>{admin.name}</span>
          <span className="font-mono text-xs uppercase text-muted">{admin.role}</span>
          <SignOutButton />
        </div>
      </aside>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
