"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authField, postJson } from "@/components/auth/form";
import type { AdjustReason } from "@/crm/admin/members";

const REASONS: Record<AdjustReason, string> = {
  missed_scan: "Missed scan",
  wrong_member: "Wrong member",
  complaint: "Complaint",
  test: "Test",
  other: "Other",
};

export function AdjustForm({ memberId, stamps, limit }: { memberId: string; stamps: number; limit: number | null }) {
  const router = useRouter();
  const [delta, setDelta] = useState("");
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const change = Number(delta);

  async function submit(form: HTMLFormElement) {
    const data = new FormData(form);
    setSaving(true);
    setMessage(null);
    const res = await postJson(`/api/admin/members/${memberId}/adjust`, {
      delta: change,
      reason: data.get("reason"),
      note: String(data.get("note") ?? "") || undefined,
      adjustmentId: requestId,
    });
    setSaving(false);
    if (!res.ok) return setMessage({ ok: false, text: res.error });
    form.reset();
    setDelta("");
    setRequestId(crypto.randomUUID());
    setMessage({ ok: true, text: "Stamps updated." });
    router.refresh();
  }

  return (
    <form
      className="flex flex-col gap-3 rounded-lg bg-tile p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(e.currentTarget);
      }}
    >
      <h2 className="font-serif text-2xl text-ink">Correct stamps</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm text-muted">
          Add or remove (use - to remove)
          <input type="number" required step={1} value={delta} onChange={(e) => setDelta(e.target.value)} className={authField} />
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted">
          Reason
          <select name="reason" required className={authField}>
            {Object.entries(REASONS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted">
          Note
          <input name="note" maxLength={200} className={authField} />
        </label>
      </div>
      <p className="text-sm text-muted">
        {Number.isInteger(change) && change !== 0 ? `New balance: ${stamps + change}. ` : ""}
        {limit === null ? "" : `You can change up to ${limit} at a time.`}
      </p>
      <button type="submit" disabled={saving} className="min-h-11 self-start rounded-full bg-walnut px-5 text-sm font-semibold text-cream disabled:opacity-60">
        {saving ? "Saving…" : "Save correction"}
      </button>
      {message && (
        <p role="status" className={message.ok ? "text-body" : "text-[#8a2b1c]"}>
          {message.text}
        </p>
      )}
    </form>
  );
}

export function StatusButton({ memberId, blocked }: { memberId: string; blocked: boolean }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    const res = await postJson(`/api/admin/members/${memberId}/status`, { status: blocked ? "active" : "blocked" });
    if (!res.ok) return setError(res.error);
    setConfirming(false);
    setError("");
    router.refresh();
  }

  return (
    <div className="flex flex-col items-start gap-2">
      {confirming ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-body">
            {blocked ? "Let this member sign in and earn again?" : "Sign this member out and stop them earning?"}
          </span>
          <button type="button" onClick={run} className="min-h-11 rounded-full bg-walnut px-5 text-sm font-semibold text-cream">
            {blocked ? "Unblock" : "Block"}
          </button>
          <button type="button" onClick={() => setConfirming(false)} className="min-h-11 text-sm underline">
            Cancel
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="min-h-11 text-sm underline">
          {blocked ? "Unblock member" : "Block member"}
        </button>
      )}
      {error && <p className="text-[#8a2b1c]">{error}</p>}
    </div>
  );
}
