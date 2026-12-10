export const STAMPS_COLLECTED = 7;

/**
 * The brushed-steel loyalty card. It fills whatever box its parent gives it and
 * every measurement is in container units (cqw), so it looks identical at any
 * size. That is what lets the membership dialog swap this card for a bigger
 * copy of itself without a visible jump before it flips.
 *
 * Sizes floor at a readable minimum so the card stays legible on small phones.
 */
export function LoyaltyCardFront() {
  return (
    <div className="@container size-full" aria-hidden="true">
      <div className="steel relative box-border flex size-full flex-col justify-between overflow-hidden rounded-[2.9cqw] p-[max(18px,6.2cqw)]">
        <div className="steel-grain absolute inset-0" />
        <div className="relative flex items-start justify-between">
          <div className="logo-mask h-[max(37px,11.2cqw)] w-[max(78px,23.8cqw)] bg-walnut" />
          <div className="text-right font-mono text-[max(9px,2.38cqw)] leading-normal tracking-[0.06em] text-[#3a3631]">
            THE REGULARS
            <br />
            Nº 0247
          </div>
        </div>
        <div className="relative grid grid-cols-10 gap-[1.43cqw]">
          {Array.from({ length: 10 }, (_, i) => {
            const base = "box-border aspect-square rounded-full";
            if (i < STAMPS_COLLECTED) return <span key={i} className={`${base} bg-walnut`} />;
            if (i === 9) return <span key={i} className={`${base} border-[1.5px] border-walnut bg-lime`} />;
            return <span key={i} className={`${base} border-[1.5px] border-[#6e6a64]`} />;
          })}
        </div>
        <div className="relative flex justify-between font-mono text-[max(9px,2.62cqw)] tracking-[0.06em] text-[#3a3631]">
          <span>{STAMPS_COLLECTED} / 10</span>
          <span>COUPÉ™ ©2026</span>
        </div>
      </div>
    </div>
  );
}
