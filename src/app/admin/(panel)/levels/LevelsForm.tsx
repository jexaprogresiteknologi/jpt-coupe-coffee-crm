"use client";

import { useState } from "react";
import { authField, postJson } from "@/components/auth/form";
import { TIER_NAMES, type Tier } from "@/crm/tiers";

export function LevelsForm({ tiers }: { tiers: Tier[] }) {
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
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save(new FormData(e.currentTarget));
      }}
    >
      {tiers.map((tier, i) => (
        <fieldset key={tier.id} className="grid gap-3 rounded-lg border border-rule p-4 sm:grid-cols-[14rem_1fr]">
          <legend className="px-1 font-serif text-2xl text-ink">{TIER_NAMES[tier.id]}</legend>
          <label className="flex flex-col gap-1 text-sm text-muted">
            Spend needed (Rp)
            <input
              name={`min-${tier.id}`}
              type="number"
              min={0}
              step={1000}
              required
              defaultValue={tier.minSpend}
              disabled={i === 0}
              className={authField}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm text-muted">
            Benefits, one per line
            <textarea name={`benefits-${tier.id}`} rows={4} defaultValue={tier.benefits.join("\n")} className={authField} />
          </label>
        </fieldset>
      ))}
      <button type="submit" disabled={saving} className="min-h-11 self-start rounded-full bg-walnut px-6 text-sm font-semibold text-cream disabled:opacity-60">
        {saving ? "Saving…" : "Save levels"}
      </button>
      {message && (
        <p role="status" className={message.ok ? "text-body" : "text-[#8a2b1c]"}>
          {message.text}
        </p>
      )}
    </form>
  );
}
