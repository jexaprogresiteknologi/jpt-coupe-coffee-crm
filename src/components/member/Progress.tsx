import { TIER_NAMES, type Standing } from "@/crm/tiers";
import { rupiah } from "@/lib/format";

/** `amounts` is false until the member's number is confirmed: then only the bar and level names show. */
export function Progress({ spent, standing, amounts = true }: { spent: number; standing: Standing; amounts?: boolean }) {
  const { next, toNext, percent } = standing;
  return (
    <section aria-label="Level progress" className="flex flex-col gap-2">
      <p className="text-base text-body">
        {!amounts ? (
          next ? `On the way to ${TIER_NAMES[next.id]}` : "You're at the highest level."
        ) : next ? (
          <>
            <strong className="text-ink">{rupiah(toNext)}</strong> more to reach {TIER_NAMES[next.id]}
          </>
        ) : (
          "You're at the highest level."
        )}
      </p>
      <div
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={next ? `Progress to ${TIER_NAMES[next.id]}` : "Highest level"}
        className="h-2.5 overflow-hidden rounded-full bg-tile"
      >
        <div className="h-full rounded-full bg-walnut" style={{ width: `${percent}%` }} />
      </div>
      {amounts && (
        <p className="font-mono text-xs text-muted">
          {rupiah(spent)}
          {next ? ` of ${rupiah(next.minSpend)}` : ""} spent in the last 12 months
        </p>
      )}
    </section>
  );
}
