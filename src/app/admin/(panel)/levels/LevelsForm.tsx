"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { field, primaryButton } from "@/components/admin/ui";
import { postJson } from "@/components/auth/form";
import { TIER_STYLE } from "@/components/member/tier-style";
import { TIER_NAMES, type Tier, type TierId } from "@/crm/tiers";
import { rupiah } from "@/lib/format";

export function LevelsForm({ tiers, counts }: { tiers: Tier[]; counts: Record<TierId, number> }) {
  const router = useRouter();
  const [amounts, setAmounts] = useState(() => tiers.map((t) => String(t.minSpend)));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(data: FormData) {
    setSaving(true);
    setMessage(null);
    const res = await postJson("/api/admin/levels", {
      tiers: tiers.map((tier, i) => ({
        id: tier.id,
        minSpend: i === 0 ? 0 : Number(data.get(`min-${tier.id}`)),
        // One benefit per line.
        benefits: String(data.get(`benefits-${tier.id}`) ?? "")
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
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
                <label className="flex flex-1 flex-col gap-1 text-sm font-medium text-ink">
                  Benefits, one per line
                  <textarea
                    name={`benefits-${tier.id}`}
                    rows={8}
                    defaultValue={tier.benefits.join("\n")}
                    className={`${field} flex-1 font-normal leading-relaxed`}
                  />
                </label>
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
