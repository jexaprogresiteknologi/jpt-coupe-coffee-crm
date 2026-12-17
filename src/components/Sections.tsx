import Image from "next/image";
import Link from "next/link";
import { LoyaltyCardFront } from "./LoyaltyCard";
import { InstagramIcon, WhatsAppIcon } from "./SocialIcons";
import { site } from "@/lib/site";

export function Hero() {
  return (
    <section
      id="home"
      className="grid scroll-mt-16 border-b border-rule lg:min-h-[680px] lg:scroll-mt-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)]"
    >
      <div className="flex flex-col justify-between gap-10 px-6 py-12 md:gap-12 md:px-14 md:py-[72px]">
        <div className="label text-xs">HOME</div>
        <div className="flex flex-col gap-7">
          <h1 className="font-serif text-[clamp(64px,8.5vw,112px)] font-normal leading-[0.9] tracking-[-0.025em]">
            A place
            <br />
            <em>between</em>
            <br />
            things.
          </h1>
          <p className="max-w-[400px] text-lg leading-[1.55] text-body [text-wrap:pretty]">
            Somewhere between home and work, between plans. Good coffee, quiet light, no rush.
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href="#menu"
              className="rounded-full bg-ink px-[26px] py-[15px] text-[15px] font-semibold text-paper hover:text-paper hover:opacity-85"
            >
              See the menu
            </a>
            <a
              href="#visit"
              className="rounded-full border-[1.5px] border-ink px-[26px] py-3.5 text-[15px] font-semibold"
            >
              Find us
            </a>
          </div>
        </div>
      </div>
      <div className="relative min-h-[380px] sm:min-h-[480px]">
        <Image
          src="/images/p-plinth.jpg"
          alt="The steel plinth and walnut wall inside Coupé"
          fill
          priority
          sizes="(min-width:1024px) 40vw, 100vw"
          className="object-cover object-[center_70%]"
        />
      </div>
    </section>
  );
}

export function Membership() {
  return (
    <section id="membership" className="scroll-mt-16 lg:scroll-mt-0">
      <div className="grid md:min-h-[780px] md:grid-cols-2">
        <div className="walnut flex flex-col justify-between gap-14 px-6 py-12 text-cream md:px-14 md:py-[72px]">
          <div className="font-mono text-xs tracking-[0.1em] text-sand-soft">LOYALTY PROGRAM</div>
          <div className="flex flex-col gap-6">
            <h2 className="font-serif text-[clamp(56px,7vw,96px)] font-normal leading-[0.92]">
              Join the
              <br />
              <em>regulars.</em>
            </h2>
            <p className="max-w-[400px] text-[17px] leading-[1.55] text-cream-soft">
              For the ones who keep coming back. A stamp for every visit, early invites, and a few
              things we only share with members.
            </p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link
                href="/member/join"
                className="rounded-full bg-cream px-7 py-[15px] text-[15px] font-semibold text-walnut hover:bg-white"
              >
                Become a member
              </Link>
              <Link
                href="/member/login"
                className="flex min-h-11 items-center text-[15px] font-semibold text-cream underline decoration-cream/40 underline-offset-4 hover:text-white hover:decoration-white"
              >
                Already a member? Sign in
              </Link>
            </div>
          </div>
        </div>
        <div className="flex items-center justify-center bg-tile px-8 py-14 md:p-14">
          {/* An example card; real numbers and stamps are on the member's own page. */}
          <div className="aspect-[420/264] w-full max-w-[420px] -rotate-4">
            <LoyaltyCardFront />
          </div>
        </div>
      </div>
    </section>
  );
}

/** Visit + footer in one: where to find us, then the sign-off. Nav entry "Visit" points here. */
/**
 * Visit and footer as one section. It sits outside the sidebar grid, so on desktop
 * it spans the full width and the sidebar scrolls away as it arrives.
 *
 * Three sizes of type and nothing else: a headline set in container units so it
 * always runs edge to edge, the facts in mid-size serif, the small print in mono.
 */
export function Footer() {
  return (
    <footer id="visit" className="scroll-mt-16 bg-tile px-6 pt-10 md:px-14 md:pt-12 lg:scroll-mt-0">
      <div className="@container border-b-[1.5px] border-ink">
        <h2 className="whitespace-nowrap pb-[0.18em] pt-[0.12em] text-center font-serif text-[clamp(52px,10.5cqw,150px)] font-normal leading-[1.05] tracking-[-0.03em]">
          See you <em>inside.</em>
        </h2>
      </div>

      <div className="flex flex-col items-center gap-9 pb-10 pt-12 text-center">
        <a
          href="#home"
          aria-label="Coupé — back to top"
          className="logo-mask block h-14 w-[120px] bg-walnut [mask-position:center] transition-opacity duration-150 hover:opacity-80"
        />

        <div className="flex flex-col items-center gap-3 text-base leading-normal">
          <dl className="grid grid-cols-[auto_auto] gap-x-5 gap-y-1.5 text-left">
            {site.hours.map((h) => (
              <div key={h.days} className="col-span-2 grid grid-cols-subgrid">
                <dt className="text-muted">{h.days}</dt>
                <dd className="tabular-nums">
                  {h.opens} – {h.closes}
                </dd>
              </div>
            ))}
          </dl>
          <a href={site.directionsUrl} className={footerLink}>
            {site.address}
          </a>
        </div>

        <div className="flex gap-1">
          <a href={site.instagramUrl} aria-label="Coupé on Instagram" className={iconLink}>
            <InstagramIcon className="size-5" />
          </a>
          <a href={site.whatsappUrl} aria-label="Coupé on WhatsApp" className={iconLink}>
            <WhatsAppIcon className="size-5" />
          </a>
        </div>
      </div>

      <div className="border-t border-chip py-4 text-center font-mono text-[11px] tracking-[0.08em] text-muted">
        COUPÉ™ ©2026
      </div>
    </footer>
  );
}

const footerLink = "transition-colors duration-150 ease-[ease] hover:text-caramel";

const iconLink =
  "grid size-11 place-items-center transition-[color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:text-caramel active:scale-[0.94]";
