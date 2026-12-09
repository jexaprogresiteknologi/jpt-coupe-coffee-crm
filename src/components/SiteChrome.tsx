"use client";

import { useEffect, useState } from "react";
import { MemberButton } from "./MembershipModal";
import { nav, site, type SectionId } from "@/lib/site";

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
}: {
  active: SectionId;
  onNavigate?: () => void;
  className: string;
}) {
  return (
    <nav aria-label="Primary" className={className}>
      {nav.map(({ id, label }, i) => (
        <a
          key={id}
          href={`#${id}`}
          onClick={onNavigate}
          aria-current={active === id ? "location" : undefined}
          className={`flex items-baseline gap-3.5 hover:text-white ${
            active === id ? "text-white" : "text-cream"
          }`}
        >
          <span className="font-mono text-[11px] text-sand">{String(i + 1).padStart(2, "0")}</span>
          {label}
        </a>
      ))}
    </nav>
  );
}

function Hours() {
  return (
    <div className="font-mono text-[11px] leading-[1.7] tracking-[0.06em] text-sand-soft">
      {site.hoursShort[0]}
      <br />
      {site.hoursShort[1]}
    </div>
  );
}

/** Desktop (lg+): fixed walnut rail on the left. */
export function Sidebar() {
  const active = useActiveSection();
  return (
    <aside className="walnut sticky top-0 hidden h-screen flex-col justify-between px-8 py-9 text-cream lg:flex">
      <div className="flex flex-col gap-14">
        <Logo className="h-14 w-[120px]" />
        <NavLinks active={active} className="flex flex-col gap-[18px] text-base" />
      </div>
      <div className="flex flex-col gap-5">
        <MemberButton className="self-start rounded-full border border-sand px-4 py-2.5 text-[13px] font-medium text-cream hover:border-white hover:text-white">
          Become a member
        </MemberButton>
        <Hours />
      </div>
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
          {open ? (
            <path d="M4 4l14 14M18 4L4 18" />
          ) : (
            <path d="M3 7h16M3 15h16" />
          )}
        </svg>
      </button>

      {open && (
        <div
          id="mobile-menu"
          className="walnut fixed inset-x-0 bottom-0 top-16 flex flex-col justify-between overflow-y-auto px-6 pb-8 pt-10"
        >
          <NavLinks
            active={active}
            onNavigate={() => setOpen(false)}
            className="flex flex-col gap-6 text-[26px]"
          />
          <div className="flex flex-col gap-5">
            <MemberButton
              onOpen={() => setOpen(false)}
              className="self-start rounded-full border border-sand px-5 py-3 text-sm font-medium text-cream"
            >
              Become a member
            </MemberButton>
            <Hours />
          </div>
        </div>
      )}
    </header>
  );
}
