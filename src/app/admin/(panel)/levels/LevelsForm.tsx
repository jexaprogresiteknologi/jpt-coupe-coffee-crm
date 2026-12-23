"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { field, primaryButton, quietButton } from "@/components/admin/ui";
import { postJson } from "@/components/auth/form";
import { TIER_STYLE } from "@/components/member/tier-style";
import {
  BENEFIT_LIMIT_NAMES,
  BENEFIT_LIMITS,
  MAX_BENEFITS,
  TIER_NAMES,
  type BenefitLimit,
  type Tier,
  type TierId,
} from "@/crm/tiers";
import { rupiah } from "@/lib/format";

/** `id` is kept for saved rows, so editing the wording doesn't hand a benefit out again. */
type Row = { key: string; id?: string; text: string; limit: BenefitLimit };

export function LevelsForm({ tiers, counts }: { tiers: Tier[]; counts: Record<TierId, number> }) {
  const router = useRouter();
  const [amounts, setAmounts] = useState(() => tiers.map((t) => String(t.minSpend)));
  const [rows, setRows] = useState<Row[][]>(() => tiers.map((t) => t.benefits.map((b) => ({ ...b, key: b.id }))));
  const setLevel = (level: number, next: Row[]) => {
    setRows(rows.map((list, i) => (i === level ? next : list)));
    setMessage(null);
  };
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(data: FormData) {
    setSaving(true);
    setMessage(null);
    const res = await postJson("/api/admin/levels", {
      tiers: tiers.map((tier, i) => ({
        id: tier.id,
        minSpend: i === 0 ? 0 : Number(data.get(`min-${tier.id}`)),
        benefits: rows[i].filter((r) => r.text.trim()).map((r) => ({ id: r.id, text: r.text, limit: r.limit })),
      })),
    });
    setSaving(false);
    setMessage(res.ok ? { ok: true, text: "Saved." } : { ok: false, text: res.error });
    // The member counts per level follow the new thresholds.
    if (res.ok) router.refresh();
  }

  return (
    <form
      className="flex flex-col gap-4"
      onChange={() => setMessage(null)}
      onSubmit={(e) => {
        e.preventDefault();
        void save(new FormData(e.currentTarget));
      }}
    >
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
        {tiers.map((tier, i) => {
          const style = TIER_STYLE[tier.id];
          return (
            <fieldset key={tier.id} className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-rule bg-card">
              <legend className="sr-only">{TIER_NAMES[tier.id]}</legend>
              <div className="px-5 py-4" style={{ background: style.card, color: style.ink }}>
                <p aria-hidden className="font-serif text-3xl">
                  {TIER_NAMES[tier.id]}
                </p>
                <p className="text-sm" style={{ color: style.soft }}>
                  {counts[tier.id]} {counts[tier.id] === 1 ? "member" : "members"}
                </p>
              </div>
              <div className="flex flex-1 flex-col gap-4 p-5">
                <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                  Spend needed (Rp)
                  <input
                    name={`min-${tier.id}`}
                    type="number"
                    min={0}
                    step={1000}
                    required
                    value={amounts[i]}
                    onChange={(e) => setAmounts(amounts.map((a, j) => (j === i ? e.target.value : a)))}
                    disabled={i === 0}
                    className={field}
                  />
                  <span className="text-xs font-normal text-muted">
                    {i === 0 ? "Everyone starts here" : `${rupiah(Number(amounts[i]) || 0)} in 12 months`}
                  </span>
                </label>
                <div className="flex flex-1 flex-col gap-3">
                  <p className="text-sm font-medium text-ink">Benefits</p>
                  {rows[i].map((row, n) => {
                    const change = (part: Partial<Row>) => setLevel(i, rows[i].map((r, j) => (j === n ? { ...r, ...part } : r)));
                    return (
                      <div key={row.key} className="flex flex-col gap-2 rounded-lg border border-rule bg-paper/60 p-2">
                        <input
                          aria-label={`${TIER_NAMES[tier.id]} benefit ${n + 1}`}
                          value={row.text}
                          maxLength={120}
                          onChange={(e) => change({ text: e.target.value })}
                          className={field}
                        />
                        <div className="flex gap-2">
                          <select
                            aria-label={`How often for ${TIER_NAMES[tier.id]} benefit ${n + 1}`}
                            value={row.limit}
                            onChange={(e) => change({ limit: e.target.value as BenefitLimit })}
                            className={`${field} min-w-0 flex-1`}
                          >
                            {BENEFIT_LIMITS.map((limit) => (
                              <option key={limit} value={limit}>
                                {BENEFIT_LIMIT_NAMES[limit]}
                              </option>
                            ))}
                          </select>
                          <button type="button" className={quietButton} onClick={() => setLevel(i, rows[i].filter((_, j) => j !== n))}>
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {rows[i].length < MAX_BENEFITS && (
                    <button
                      type="button"
                      className={quietButton}
                      onClick={() => setLevel(i, [...rows[i], { key: crypto.randomUUID(), text: "", limit: "info" }])}
                    >
                      Add a benefit
                    </button>
                  )}
                </div>
              </div>
            </fieldset>
          );
        })}
      </div>
      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-end gap-4 border-t border-rule bg-paper px-4 py-3 sm:-mx-8 sm:px-8">
        {message && (
          <p role="status" className={`text-sm ${message.ok ? "text-body" : "text-[#8a2b1c]"}`}>
            {message.text}
          </p>
        )}
        <button type="submit" disabled={saving} className={primaryButton}>
          {saving ? "Saving…" : "Save levels"}
        </button>
      </div>
    </form>
  );
}
