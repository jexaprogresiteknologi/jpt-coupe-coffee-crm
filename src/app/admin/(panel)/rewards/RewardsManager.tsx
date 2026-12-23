"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { field, Panel, primaryButton, quietButton, Tag } from "@/components/admin/ui";
import { postJson } from "@/components/auth/form";
import type { Reward } from "@/crm/rewards/catalog";

export function RewardsManager({ rewards }: { rewards: Reward[] }) {
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(reward: Omit<Reward, "id"> & { id?: string }) {
    setBusy(true);
    setMessage(null);
    const res = await postJson("/api/admin/rewards", reward);
    setBusy(false);
    setMessage(res.ok ? { ok: true, text: "Saved." } : { ok: false, text: res.error });
    if (res.ok) router.refresh();
    return res.ok;
  }

  function read(form: HTMLFormElement) {
    const data = new FormData(form);
    const promo = String(data.get("promo") ?? "").trim();
    return {
      name: String(data.get("name")),
      stampCost: Number(data.get("cost")),
      runchisePromoId: promo ? Number(promo) : null,
    };
  }

  const fields = (reward?: Reward) => (
    <>
      <label className="flex flex-col gap-1 text-sm text-muted">
        Reward
        <input name="name" required maxLength={80} defaultValue={reward?.name} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm text-muted">
        Stamps
        <input name="cost" type="number" required min={1} max={1000} defaultValue={reward?.stampCost} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-sm text-muted">
        Runchise promo id (optional)
        <input name="promo" type="number" min={1} defaultValue={reward?.runchisePromoId ?? ""} className={field} />
      </label>
    </>
  );
  const grid = "grid gap-3 md:grid-cols-[minmax(0,1fr)_7rem_14rem_auto] md:items-end";

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {message && (
        <p role="status" className={`text-sm ${message.ok ? "text-body" : "text-[#8a2b1c]"}`}>
          {message.text}
        </p>
      )}
      <Panel title="Rewards" note={rewards.length === 0 ? "None yet. Members can't redeem until you add one." : undefined}>
        <ul className="flex flex-col divide-y divide-rule">
          {rewards.map((reward) => (
            <li key={reward.id} className="py-4 first:pt-0 last:pb-0">
              <form
                className={grid}
                onSubmit={(e) => {
                  e.preventDefault();
                  void save({ ...read(e.currentTarget), id: reward.id, active: reward.active });
                }}
              >
                {fields(reward)}
                <div className="flex flex-wrap items-center gap-2">
                  <button type="submit" disabled={busy} className={primaryButton}>
                    Save
                  </button>
                  <button type="button" disabled={busy} className={quietButton} onClick={() => void save({ ...reward, active: !reward.active })}>
                    {reward.active ? "Switch off" : "Switch on"}
                  </button>
                  {!reward.active && <Tag tone="bad">Off</Tag>}
                </div>
              </form>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Add a reward">
        <form
          className={grid}
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            void save({ ...read(form), active: true }).then((ok) => ok && form.reset());
          }}
        >
          {fields()}
          <button type="submit" disabled={busy} className={primaryButton}>
            Add
          </button>
        </form>
      </Panel>
    </div>
  );
}
