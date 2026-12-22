"use client";

import { useState } from "react";
import { authField, postJson } from "@/components/auth/form";

export function ProfileForm(initial: { name: string; marketingEmail: boolean; marketingWhatsapp: boolean }) {
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(form: FormData) {
    setSaving(true);
    setMessage(null);
    const res = await postJson("/api/member/profile", {
      name: form.get("name"),
      marketingEmail: form.get("marketingEmail") === "on",
      marketingWhatsapp: form.get("marketingWhatsapp") === "on",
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
      <label className="flex flex-col gap-1 text-sm text-muted">
        Name
        <input name="name" required maxLength={80} defaultValue={initial.name} autoComplete="name" className={authField} />
      </label>
      <label className="flex min-h-11 items-center gap-3 text-base text-body">
        <input type="checkbox" name="marketingEmail" defaultChecked={initial.marketingEmail} className="size-5" />
        Send me news and offers by email
      </label>
      <label className="flex min-h-11 items-center gap-3 text-base text-body">
        <input type="checkbox" name="marketingWhatsapp" defaultChecked={initial.marketingWhatsapp} className="size-5" />
        Send me news and offers on WhatsApp
      </label>
      <button type="submit" disabled={saving} className="min-h-12 rounded-full bg-walnut px-6 text-base font-semibold text-cream disabled:opacity-60">
        {saving ? "Saving…" : "Save"}
      </button>
      {message && (
        <p role="status" className={`text-base ${message.ok ? "text-body" : "text-[#8a2b1c]"}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}
