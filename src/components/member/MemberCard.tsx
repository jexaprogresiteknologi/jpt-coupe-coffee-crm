import { TIER_NAMES, type TierId } from "@/crm/tiers";
import { memberNumber } from "@/lib/format";
import { TIER_STYLE } from "./tier-style";

/** Above this, dots would not fit on the card, so the count is written out. */
const MOST_DOTS = 20;

export function MemberCard({
  tier,
  memberNo,
  name,
  stamps,
  size,
}: {
  tier: TierId;
  memberNo: number;
  name: string;
  stamps: number;
  /** Stamps on a full card: the price of the cheapest reward. */
  size: number;
}) {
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
      {size > MOST_DOTS ? (
        <p className="relative font-serif text-3xl">
          {stamps} / {size} stamps
        </p>
      ) : (
        <div className="relative grid grid-cols-10 gap-1.5" role="img" aria-label={`${stamps} of ${size} stamps`}>
          {Array.from({ length: size }, (_, i) => (
            <span
              key={i}
              className="aspect-square rounded-full border-[1.5px]"
              style={{ borderColor: style.dot, background: i < stamps ? style.dot : "transparent", opacity: i < stamps ? 1 : 0.45 }}
            />
          ))}
        </div>
      )}
      <div className="relative flex items-end justify-between gap-3">
        <span className="truncate text-base font-semibold">{name}</span>
        <span className="font-serif text-3xl leading-none">{TIER_NAMES[tier]}</span>
      </div>
    </div>
  );
}
