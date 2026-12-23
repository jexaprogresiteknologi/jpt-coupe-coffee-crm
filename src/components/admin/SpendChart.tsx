/** Member spending by month: one series, so no legend. The table below it is for screen readers. */
import type { Month } from "@/crm/admin/reports";
import { rupiah } from "@/lib/format";

const monthName = (key: string, style: "short" | "long") =>
  new Date(`${key}-15T00:00:00Z`).toLocaleDateString("en-GB", { month: style, year: style === "long" ? "numeric" : undefined, timeZone: "UTC" });

/** 750000 → "750 rb", 2500000 → "2,5 jt": the short forms used in Indonesia. */
const compact = (amount: number) =>
  amount >= 1_000_000
    ? `${(amount / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`
    : amount >= 1_000
      ? `${Math.round(amount / 1_000).toLocaleString("id-ID")} rb`
      : String(amount);

/** The next round number above the tallest month, so the gridlines are readable. */
function ceiling(max: number) {
  if (max <= 0) return 100_000;
  const step = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 8, 10].map((n) => n * step).find((n) => n >= max)!;
}

export function SpendChart({ months }: { months: Month[] }) {
  const max = Math.max(...months.map((m) => m.amount));
  const top = ceiling(max);
  const marks = [top, top / 2, 0];
  return (
    <div>
      <div className="flex gap-3" aria-hidden>
        <div className="relative h-60 w-12 shrink-0 text-right text-xs text-muted">
          {marks.map((mark) => (
            <span key={mark} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(mark / top) * 100}%` }}>
              {compact(mark)}
            </span>
          ))}
        </div>
        <div className="relative h-60 flex-1">
          {marks.map((mark) => (
            <span key={mark} className="absolute inset-x-0 border-t border-rule" style={{ bottom: `${(mark / top) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end gap-1 sm:gap-3">
            {months.map((m, i) => (
              <div key={m.month} className="group relative flex h-full flex-1 items-end justify-center">
                <div
                  className="w-full max-w-10 rounded-t bg-walnut transition-colors group-hover:bg-caramel"
                  style={{ height: `${(m.amount / top) * 100}%` }}
                />
                {m.amount > 0 && (m.amount === max || i === months.length - 1) && (
                  <span className="absolute hidden whitespace-nowrap text-xs font-medium text-ink sm:block sm:group-hover:hidden" style={{ bottom: `calc(${(m.amount / top) * 100}% + 4px)` }}>
                    {compact(m.amount)}
                  </span>
                )}
                <span
                  className={`pointer-events-none absolute top-0 z-10 hidden whitespace-nowrap rounded-lg bg-ink px-3 py-2 text-xs text-paper group-hover:block ${
                    i < 2 ? "left-0" : i > months.length - 3 ? "right-0" : ""
                  }`}
                >
                  <span className="block font-medium">{monthName(m.month, "long")}</span>
                  {rupiah(m.amount)} · {m.purchases} {m.purchases === 1 ? "purchase" : "purchases"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-2 flex gap-3 text-xs text-muted" aria-hidden>
        <span className="w-12 shrink-0" />
        <div className="flex flex-1 gap-1 sm:gap-3">
          {months.map((m) => (
            // One letter on a phone, so each label stays under its own column.
            <span key={m.month} className="min-w-0 flex-1 text-center">
              <span className="sm:hidden">{monthName(m.month, "short")[0]}</span>
              <span className="hidden sm:inline">{monthName(m.month, "short")}</span>
            </span>
          ))}
        </div>
      </div>
      <table className="sr-only">
        <caption>Member spending by month</caption>
        <thead>
          <tr>
            <th>Month</th>
            <th>Spent</th>
            <th>Purchases</th>
          </tr>
        </thead>
        <tbody>
          {months.map((m) => (
            <tr key={m.month}>
              <td>{monthName(m.month, "long")}</td>
              <td>{rupiah(m.amount)}</td>
              <td>{m.purchases}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
