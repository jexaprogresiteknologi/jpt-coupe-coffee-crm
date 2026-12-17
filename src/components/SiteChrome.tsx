"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { nav, type SectionId } from "@/lib/site";

/** Highlights the nav entry for whichever section is crossing the middle of the viewport. */
function useActiveSection(): SectionId {
  const [active, setActive] = useState<SectionId>("home");

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id as SectionId);
        }
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    for (const { id } of nav) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  return active;
}

function Logo({ className }: { className?: string }) {
  return (
    <a
      href="#home"
      aria-label="Coupé — home"
      className={`logo-mask block bg-cream hover:bg-white ${className ?? ""}`}
    />
  );
}

function NavLinks({
  active,
  onNavigate,
  className,
  reveal,
}: {
  active: SectionId;
  onNavigate?: () => void;
  className: string;
  /** Mobile menu only: fades the links in one after another as the menu opens. */
  reveal?: boolean;
}) {
  return (
    <nav aria-label="Primary" className={className}>
      {nav.map(({ id, label }, i) => (
        <a
          key={id}
          href={`#${id}`}
          onClick={onNavigate}
          aria-current={active === id ? "location" : undefined}
          style={reveal === undefined ? undefined : { transitionDelay: reveal ? `${100 + i * 50}ms` : "0ms" }}
          className={`flex hover:text-white ${
            active === id ? "text-white" : "text-cream"
          } ${
            reveal === undefined
              ? ""
              : `transition-[opacity,translate] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:translate-y-0 ${
                  reveal
                    ? "translate-y-0 opacity-100 duration-[360ms]"
                    : "translate-y-3 opacity-0 duration-150"
                }`
          }`}
        >
          {label}
        </a>
      ))}
    </nav>
  );
}

/** Takes members to their own pages. Sits apart from the section links, which scroll this page. */
function MemberLink({ className, onNavigate }: { className: string; onNavigate?: () => void }) {
  return (
    <Link href="/member" onClick={onNavigate} className={className}>
      Member sign in
    </Link>
  );
}

/** Desktop (lg+): fixed walnut rail on the left. */
export function Sidebar() {
  const active = useActiveSection();
  return (
    <aside className="walnut sticky top-0 hidden h-screen flex-col px-8 py-9 text-cream lg:flex">
      <div className="flex flex-col gap-14">
        <Logo className="h-14 w-[120px]" />
        <NavLinks active={active} className="flex flex-col gap-[18px] text-base" />
      </div>
      <MemberLink className="mt-auto flex min-h-11 items-center self-start rounded-full border border-cream/40 px-5 text-sm font-semibold text-cream hover:border-white hover:text-white" />
    </aside>
  );
}

/** Below lg: sticky top bar with a full-screen walnut menu. */
export function MobileBar() {
  const active = useActiveSection();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  return (
    <header className="walnut sticky top-0 z-40 flex h-16 items-center justify-between px-6 text-cream lg:hidden">
      <Logo className="h-9 w-[78px]" />
      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((v) => !v)}
        className="-mr-3 grid size-11 cursor-pointer place-items-center"
      >
        <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          {/* Two bars that meet in the middle and cross into an X. */}
          <path
            d="M3 7h16"
            className={`origin-center transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] [transform-box:fill-box] ${
              open ? "translate-y-1 rotate-45" : ""
            }`}
          />
          <path
            d="M3 15h16"
            className={`origin-center transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] [transform-box:fill-box] ${
              open ? "-translate-y-1 -rotate-45" : ""
            }`}
          />
        </svg>
      </button>

      {/* Always mounted so it can animate out; `inert` keeps it unreachable while closed. */}
      <div
        id="mobile-menu"
        data-lenis-prevent
        inert={!open}
        className={`walnut fixed inset-x-0 bottom-0 top-16 flex flex-col overflow-y-auto px-6 pb-8 pt-10 motion-reduce:[clip-path:none] ${
          open
            ? "visible [clip-path:inset(0)] transition-[clip-path] duration-[420ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:opacity-100 motion-reduce:transition-opacity motion-reduce:duration-150"
            : "invisible [clip-path:inset(0_0_100%_0)] transition-[clip-path,visibility] duration-[240ms] ease-[cubic-bezier(0.23,1,0.32,1)] [transition-delay:0s,240ms] motion-reduce:opacity-0 motion-reduce:transition-[opacity,visibility] motion-reduce:duration-150 motion-reduce:[transition-delay:0s,150ms]"
        }`}
      >
        <NavLinks
          active={active}
          reveal={open}
          onNavigate={() => setOpen(false)}
          className="flex flex-col gap-6 text-[26px]"
        />
        <MemberLink
          onNavigate={() => setOpen(false)}
          className="mt-10 flex min-h-12 items-center self-start rounded-full border border-cream/40 px-6 text-base font-semibold text-cream hover:border-white hover:text-white"
        />
      </div>
    </header>
  );
}
