import { TIER_NAMES, type TierId } from "@/crm/tiers";
import { memberNumber } from "@/lib/format";
import { TIER_STYLE } from "./tier-style";

/** Stamps on a full card. Placeholder until the owner decides the earn rule (O1). */
export const CARD_SIZE = 10;

export function MemberCard({ tier, memberNo, name, stamps }: { tier: TierId; memberNo: number; name: string; stamps: number }) {
  const style = TIER_STYLE[tier];
  return (
    <div
      className="steel relative flex aspect-[420/264] w-full flex-col justify-between overflow-hidden rounded-xl p-5"
      style={{ background: style.card, color: style.ink }}
    >
      <div className="steel-grain absolute inset-0" aria-hidden="true" />
      <div className="relative flex items-start justify-between">
        <div className="logo-mask h-10 w-[84px]" style={{ backgroundColor: style.logo }} aria-hidden="true" />
        <div className="text-right font-mono text-[11px] uppercase leading-relaxed tracking-[0.08em]" style={{ color: style.soft }}>
          The Regulars
          <br />
          {memberNumber(memberNo)}
        </div>
      </div>
      <div className="relative flex gap-1.5" role="img" aria-label={`${stamps} stamps`}>
        {Array.from({ length: CARD_SIZE }, (_, i) => (
          <span
            key={i}
            className="aspect-square flex-1 rounded-full border-[1.5px]"
            style={{ borderColor: style.dot, background: i < stamps ? style.dot : "transparent", opacity: i < stamps ? 1 : 0.45 }}
          />
        ))}
      </div>
      <div className="relative flex items-end justify-between gap-3">
        <span className="truncate text-base font-semibold">{name}</span>
        <span className="font-serif text-3xl leading-none">{TIER_NAMES[tier]}</span>
      </div>
    </div>
  );
}
