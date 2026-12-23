"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { REASON_LABELS } from "@/components/admin/reasons";
import { field, primaryButton, quietButton } from "@/components/admin/ui";
import { postJson } from "@/components/auth/form";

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
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(e.currentTarget);
      }}
    >
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm text-muted">
          Add or remove (use - to remove)
          <input type="number" required step={1} value={delta} onChange={(e) => setDelta(e.target.value)} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted">
          Reason
          <select name="reason" required className={field}>
            {Object.entries(REASON_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted">
          Note
          <input name="note" maxLength={200} className={field} />
        </label>
      </div>
      <p className="text-sm text-muted">
        {Number.isInteger(change) && change !== 0 ? `New balance: ${stamps + change}. ` : ""}
        {limit === null ? "" : `You can change up to ${limit} at a time.`}
      </p>
      <button type="submit" disabled={saving} className={`${primaryButton} self-start`}>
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
    <div className="flex flex-col items-end gap-2">
      {confirming ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-body">
            {blocked ? "Let this member sign in and earn again?" : "Sign this member out and stop them earning?"}
          </span>
          <button type="button" onClick={run} className={primaryButton}>
            {blocked ? "Unblock" : "Block"}
          </button>
          <button type="button" onClick={() => setConfirming(false)} className={quietButton}>
            Cancel
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className={quietButton}>
          {blocked ? "Unblock member" : "Block member"}
        </button>
      )}
      {error && <p className="text-[#8a2b1c]">{error}</p>}
    </div>
  );
}

export function PhoneCheck({ memberId, phone, code, canRelease }: { memberId: string; phone: string; code: string; canRelease: boolean }) {
  const router = useRouter();
  const [releasing, setReleasing] = useState(false);
  const [error, setError] = useState("");

  async function run(action: "confirm-phone" | "release") {
    setError("");
    const res = await postJson(`/api/admin/members/${memberId}/${action}`, {});
    if (!res.ok) return setError(res.error);
    if (action === "release") router.replace("/admin/members");
    else router.refresh();
  }

  return (
    <div className="flex flex-col gap-3 text-sm text-body">
      <p>
        Check that a WhatsApp message with code <strong className="font-mono text-ink">{code}</strong> came from{" "}
        <strong className="text-ink">{phone}</strong>, or that they show it on that phone.
      </p>
      <button type="button" onClick={() => run("confirm-phone")} className={`${primaryButton} self-start`}>
        Confirm number
      </button>
      {canRelease &&
        (releasing ? (
          <div className="flex flex-col gap-2 rounded-lg border border-rule p-3">
            <p>Delete this account and its personal data, so the real owner of the number can join?</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => run("release")} className={primaryButton}>
                Delete account
              </button>
              <button type="button" onClick={() => setReleasing(false)} className={quietButton}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setReleasing(true)} className="self-start underline">
            The number belongs to someone else
          </button>
        ))}
      {error && <p className="text-[#8a2b1c]">{error}</p>}
    </div>
  );
}

export function RelinkForm({ memberId, customerId }: { memberId: string; customerId: string }) {
  const router = useRouter();
  const [value, setValue] = useState(customerId);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function save() {
    setMessage(null);
    const res = await postJson(`/api/admin/members/${memberId}/relink`, { customerId: value.trim() ? Number(value) : null });
    setMessage(res.ok ? { ok: true, text: "Saved." } : { ok: false, text: res.error });
    if (res.ok) router.refresh();
  }

  return (
    <form
      className="flex flex-col items-start gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <label className="flex w-full flex-col gap-1 text-sm text-muted">
        Runchise customer id (empty to look again)
        <input type="number" min={1} value={value} onChange={(e) => setValue(e.target.value)} className={field} />
      </label>
      <button type="submit" className={quietButton}>
        Save link
      </button>
      {message && (
        <p role="status" className={`text-sm ${message.ok ? "text-body" : "text-[#8a2b1c]"}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}
