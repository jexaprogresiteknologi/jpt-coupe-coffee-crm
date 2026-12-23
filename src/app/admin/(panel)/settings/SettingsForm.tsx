"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { field, Panel, primaryButton, quietButton } from "@/components/admin/ui";
import { postJson } from "@/components/auth/form";
import type { Settings } from "@/crm/settings";

const label = "flex flex-col gap-1 text-sm font-medium text-ink";
const hint = "text-xs font-normal text-muted";

export function SettingsForm({ settings }: { settings: Settings }) {
  const router = useRouter();
  const rule = settings.earnRule;
  const [on, setOn] = useState(Boolean(rule));
  const [ids, setIds] = useState(rule?.categoryIds.join(", ") ?? "");
  const [categories, setCategories] = useState<{ id: number; name: string }[] | null>(null);
  const [categoryError, setCategoryError] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const chosen = ids.split(/[\s,]+/).filter(Boolean).map(Number);

  async function loadCategories() {
    setCategoryError("");
    const res = await postJson("/api/admin/settings/categories", {});
    const data = res.data as { ok?: boolean; categories?: { id: number; name: string }[]; message?: string } | undefined;
    if (res.ok && data?.ok) setCategories(data.categories ?? []);
    else setCategoryError(data?.message ?? res.error);
  }

  async function save(data: FormData) {
    const number = (name: string) => Number(data.get(name));
    const optional = (name: string) => (String(data.get(name) ?? "").trim() ? number(name) : null);
    setSaving(true);
    setMessage(null);
    const res = await postJson("/api/admin/settings", {
      earnRule: on
        ? { stampsPerDrink: number("perDrink"), minUnitPrice: number("minPrice"), categoryIds: chosen, maxPerBill: optional("maxPerBill") }
        : null,
      dailyStampCap: optional("dailyCap"),
      staffAdjustLimit: number("staffLimit"),
      codeLifetimeSeconds: number("lifetime") * 60,
      redeemMethod: data.get("method"),
    });
    setSaving(false);
    setMessage(res.ok ? { ok: true, text: "Saved." } : { ok: false, text: res.error });
    if (res.ok) router.refresh();
  }

  return (
    <form
      className="flex max-w-4xl flex-col gap-4"
      onChange={() => setMessage(null)}
      onSubmit={(e) => {
        e.preventDefault();
        void save(new FormData(e.currentTarget));
      }}
    >
      <Panel title="Stamps">
        <div className="flex flex-col gap-4">
          <label className="flex items-center gap-3 text-sm text-ink">
            <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} className="size-4 accent-walnut" />
            Give stamps for purchases
          </label>
          {on && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <label className={label}>
                  Stamps per drink
                  <input name="perDrink" type="number" min={1} required defaultValue={rule?.stampsPerDrink} className={field} />
                </label>
                <label className={label}>
                  Lowest price that counts (Rp)
                  <input name="minPrice" type="number" min={0} required defaultValue={rule?.minUnitPrice} className={field} />
                </label>
                <label className={label}>
                  Most per bill
                  <input name="maxPerBill" type="number" min={1} defaultValue={rule?.maxPerBill ?? ""} className={field} />
                  <span className={hint}>Empty: no limit</span>
                </label>
              </div>
              <label className={label}>
                Category ids that earn
                <input value={ids} onChange={(e) => setIds(e.target.value)} required placeholder="e.g. 12, 13" className={field} />
                <span className={hint}>The Runchise product categories that count as drinks.</span>
              </label>
              <button type="button" onClick={() => void loadCategories()} className={`${quietButton} self-start`}>
                Choose from Runchise
              </button>
              {categoryError && <p className="text-sm text-[#8a2b1c]">{categoryError}</p>}
              {categories && (
                <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {categories.map((c) => (
                    <li key={c.id}>
                      <label className="flex items-center gap-2 text-sm text-body">
                        <input
                          type="checkbox"
                          checked={chosen.includes(c.id)}
                          onChange={(e) =>
                            setIds((e.target.checked ? [...chosen, c.id] : chosen.filter((n) => n !== c.id)).join(", "))
                          }
                          className="size-4 accent-walnut"
                        />
                        {c.name}
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          <label className={`${label} sm:max-w-xs`}>
            Most stamps per member per day
            <input name="dailyCap" type="number" min={1} defaultValue={settings.dailyStampCap ?? ""} className={field} />
            <span className={hint}>Empty: no limit</span>
          </label>
        </div>
      </Panel>
      <Panel title="Rewards and staff">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className={label}>
            A reward code lasts (minutes)
            <input
              name="lifetime"
              type="number"
              min={1}
              max={60}
              required
              defaultValue={Math.round(settings.codeLifetimeSeconds / 60)}
              className={field}
            />
          </label>
          <label className={label}>
            Staff can correct up to (stamps)
            <input name="staffLimit" type="number" min={0} required defaultValue={settings.staffAdjustLimit} className={field} />
            <span className={hint}>Owners have no limit</span>
          </label>
          <label className={label}>
            Reward codes are entered
            <select name="method" defaultValue={settings.redeemMethod} className={field}>
              <option value="counter">On the Counter page here</option>
              <option value="runchise_promo">In the Runchise cashier app</option>
            </select>
            <span className={hint}>Use the cashier app only after it has been tested at the counter.</span>
          </label>
        </div>
      </Panel>
      <div className="flex flex-wrap items-center justify-end gap-4">
        {message && (
          <p role="status" className={`text-sm ${message.ok ? "text-body" : "text-[#8a2b1c]"}`}>
            {message.text}
          </p>
        )}
        <button type="submit" disabled={saving} className={primaryButton}>
          {saving ? "Saving…" : "Save settings"}
        </button>
      </div>
    </form>
  );
}
