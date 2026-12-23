import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Nav, type NavItem } from "@/components/admin/Nav";
import type { Role } from "@/crm/admin/audit";
import { hasRole } from "@/crm/admin/guard";
import { requireAdmin } from "@/lib/admin-auth";
import { brand } from "@/lib/brand";
import { SignOutButton } from "./SignOutButton";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
};
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

/** The shell: navigation filtered by role. */
const NAV: (NavItem & { role: Role })[] = [
  { href: "/admin", label: "Overview", icon: "overview", role: "staff" },
  { href: "/admin/counter", label: "Counter", icon: "counter", role: "cashier" },
  { href: "/admin/members", label: "Members", icon: "members", role: "staff" },
  { href: "/admin/reports", label: "Reports", icon: "reports", role: "owner" },
  { href: "/admin/problems", label: "Problems", icon: "problems", role: "staff" },
  { href: "/admin/levels", label: "Levels", icon: "levels", role: "owner" },
  { href: "/admin/rewards", label: "Rewards", icon: "rewards", role: "owner" },
  { href: "/admin/users", label: "Admin users", icon: "users", role: "owner" },
  { href: "/admin/integration", label: "Connections", icon: "integration", role: "owner" },
  { href: "/admin/settings", label: "Settings", icon: "settings", role: "owner" },
  { href: "/admin/audit", label: "Audit log", icon: "audit", role: "owner" },
];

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
  const admin = await requireAdmin("cashier");
  const items = NAV.filter((item) => hasRole(admin, item.role)).map(({ href, label, icon }) => ({ href, label, icon }));
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="walnut flex flex-col gap-4 px-4 py-4 lg:sticky lg:top-0 lg:h-dvh lg:gap-8 lg:py-6">
        <div className="flex flex-col items-start gap-2 px-3">
          <Link href="/admin" aria-label={`${brand.name} admin home`} className="logo-mask block h-14 w-[120px] bg-cream hover:bg-white" />
          <p className="font-mono text-xs uppercase tracking-widest text-sand">{brand.program} · Admin</p>
        </div>
        <Nav items={items} />
        <div className="flex items-center justify-between gap-3 border-t border-white/15 px-3 pt-4 lg:mt-auto">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-cream">{admin.name}</p>
            <p className="text-xs capitalize text-sand">{admin.role}</p>
          </div>
          <SignOutButton />
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 sm:px-8 lg:py-8">
        <div className="mx-auto w-full max-w-[100rem]">{children}</div>
      </main>
    </div>
  );
}
