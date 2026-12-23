import Link from "next/link";
import type { ReactNode } from "react";

const TABS = [
  { href: "/member", label: "Card" },
  { href: "/member/rewards", label: "Rewards" },
  { href: "/member/levels", label: "Levels" },
  { href: "/member/history", label: "History" },
  { href: "/member/profile", label: "Profile" },
] as const;

export type Tab = (typeof TABS)[number]["href"];

/** The frame of the signed-in pages. */
export function MemberShell({ current, children }: { current: Tab; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <header className="flex items-center justify-between px-5 pt-4">
        <Link href="/" aria-label="Coupé home" className="logo-mask block h-9 w-[76px] bg-walnut" />
        <span className="font-mono text-xs uppercase tracking-widest text-muted">The Regulars</span>
      </header>
      <main className="flex flex-1 flex-col gap-7 px-5 py-6">{children}</main>
      <nav aria-label="Member" className="sticky bottom-0 grid grid-cols-5 border-t border-rule bg-paper">
        {TABS.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={current === tab.href ? "page" : undefined}
            className={`flex min-h-14 items-center justify-center text-sm ${
              current === tab.href ? "font-semibold text-ink shadow-[inset_0_2px_0_var(--color-walnut)]" : "text-muted"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export const Loading = () => <p className="p-6 text-base text-muted">Loading…</p>;

export const Heading = ({ children }: { children: ReactNode }) => (
  <h2 className="font-mono text-xs uppercase tracking-widest text-muted">{children}</h2>
);
