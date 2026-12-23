import type { Benefit, BenefitLimit } from "@/crm/tiers";

const HOW_OFTEN: Record<BenefitLimit, string> = {
  info: "",
  every_visit: "every visit",
  monthly: "once a month",
  birthday_month: "in your birthday month",
};

export function Benefits({ items, used, locked = false }: { items: Benefit[]; used?: Set<string>; locked?: boolean }) {
  if (items.length === 0) return <p className="text-base text-muted">Benefits to be announced.</p>;
  return (
    <ul className={`flex flex-col gap-2 text-base ${locked ? "text-muted" : "text-body"}`}>
      {items.map((item) => (
        <li key={item.id} className="flex gap-3">
          <span aria-hidden="true">{locked || used?.has(item.id) ? "○" : "●"}</span>
          <span>
            {item.text}
            {HOW_OFTEN[item.limit] && <span className="text-sm text-muted"> · {HOW_OFTEN[item.limit]}</span>}
            {used?.has(item.id) && <span className="text-sm text-muted"> · used</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
