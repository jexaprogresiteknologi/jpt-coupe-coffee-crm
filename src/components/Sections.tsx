import Image from "next/image";
import { MemberButton } from "./MembershipModal";
import { site } from "@/lib/site";

export function Hero() {
  return (
    <section
      id="home"
      className="grid scroll-mt-16 border-b border-rule lg:min-h-[680px] lg:scroll-mt-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)]"
    >
      <div className="flex flex-col justify-between gap-10 px-6 py-12 md:gap-12 md:px-14 md:py-[72px]">
        <div className="label text-xs">Nº 01 — HOME</div>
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

const STAMPS_COLLECTED = 7;

/** Brushed-steel loyalty card. Static illustration for now (7 / 10). */
function LoyaltyCard() {
  return (
    <div
      className="steel relative box-border flex aspect-[420/264] w-full max-w-[420px] -rotate-4 flex-col justify-between overflow-hidden rounded-xl p-5 sm:p-[26px]"
      aria-hidden="true"
    >
      <div className="steel-grain absolute inset-0" />
      <div className="relative flex items-start justify-between">
        <div className="logo-mask h-[47px] w-[100px] bg-walnut" />
        <div className="text-right font-mono text-[10px] leading-normal tracking-[0.06em] text-[#3a3631]">
          THE REGULARS
          <br />
          Nº 0247
        </div>
      </div>
      <div className="relative grid grid-cols-10 gap-1.5">
        {Array.from({ length: 10 }, (_, i) => {
          const base = "box-border aspect-square rounded-full";
          if (i < STAMPS_COLLECTED) return <span key={i} className={`${base} bg-walnut`} />;
          if (i === 9) return <span key={i} className={`${base} border-[1.5px] border-walnut bg-lime`} />;
          return <span key={i} className={`${base} border-[1.5px] border-[#6e6a64]`} />;
        })}
      </div>
      <div className="relative flex justify-between font-mono text-[11px] tracking-[0.06em] text-[#3a3631]">
        <span>{STAMPS_COLLECTED} / 10</span>
        <span>COUPÉ™ ©2026</span>
      </div>
    </div>
  );
}

const perks = [
  { n: "01 — STAMPS", title: "Tenth cup on us", body: "One stamp per drink. Fill the row, the next one's free." },
  { n: "02 — FIRST LOOK", title: "Early invites", body: "Cuppings, new menus and events — members hear first." },
  { n: "03 — ON THE HOUSE", title: "A birthday drink", body: "Any drink, any size, the week of your birthday." },
];

export function Membership() {
  return (
    <section id="membership" className="scroll-mt-16 border-b border-rule lg:scroll-mt-0">
      <div className="grid md:grid-cols-2">
        <div className="walnut flex flex-col justify-between gap-14 px-6 py-12 text-cream md:min-h-[560px] md:px-14 md:py-[72px]">
          <div className="font-mono text-xs tracking-[0.1em] text-sand-soft">Nº 03 — MEMBERSHIP</div>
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
            <MemberButton className="self-start rounded-full bg-cream px-7 py-[15px] text-[15px] font-semibold text-walnut hover:bg-white">
              Become a member
            </MemberButton>
          </div>
        </div>
        <div className="flex items-center justify-center bg-tile px-8 py-14 md:p-14">
          <LoyaltyCard />
        </div>
      </div>
      <div className="grid gap-8 px-6 py-12 md:p-14 lg:grid-cols-3 lg:gap-10">
        {perks.map((p) => (
          <div key={p.n} className="flex flex-col gap-2.5 border-t-[1.5px] border-ink pt-[18px]">
            <span className="label text-[11px]">{p.n}</span>
            <span className="font-serif text-[30px] leading-[1.05]">{p.title}</span>
            <span className="text-[15px] leading-normal text-body">{p.body}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Visit() {
  return (
    <section id="visit" className="grid scroll-mt-16 lg:scroll-mt-0 md:grid-cols-2">
      <div className="flex flex-col gap-8 px-6 py-14 md:px-14 md:py-20">
        <div className="label text-xs">Nº 04 — VISIT</div>
        <h2 className="font-serif text-[clamp(52px,10vw,72px)] font-normal leading-[0.95]">
          Find the
          <br />
          <em>ferns.</em>
        </h2>
        <dl className="flex flex-col text-base">
          {site.hours.map((h) => (
            <div key={h.days} className="flex justify-between gap-4 border-t border-rule py-3.5">
              <dt className="text-muted">{h.days}</dt>
              <dd>{h.time}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-4 border-y border-rule py-3.5">
            <dt className="text-muted">Address</dt>
            <dd className="text-right">{site.address}</dd>
          </div>
        </dl>
        <a
          href={site.directionsUrl}
          className="self-start rounded-full bg-ink px-[26px] py-[15px] text-[15px] font-semibold text-paper hover:text-paper hover:opacity-85"
        >
          Get directions
        </a>
      </div>
      <div className="relative min-h-[340px] md:min-h-[520px]">
        <Image
          src="/images/p-front.jpg"
          alt="The Coupé shopfront"
          fill
          sizes="(min-width:768px) 50vw, 100vw"
          className="object-cover object-[center_60%]"
        />
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="flex flex-wrap justify-between gap-3 bg-ink px-6 py-[22px] font-mono text-[11px] tracking-[0.08em] text-sand-soft md:px-14">
      <span>COUPÉ™ &amp; ©2026 ALL RIGHTS RESERVED.</span>
      <span>
        <a href={site.instagramUrl} className="hover:text-white">INSTAGRAM</a>
        {" · "}
        <a href={site.whatsappUrl} className="hover:text-white">WHATSAPP</a>
      </span>
    </footer>
  );
}
