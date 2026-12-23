"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authField, postJson } from "@/components/auth/form";

export function DeleteAccount() {
  const router = useRouter();
  const [step, setStep] = useState<"closed" | "ask" | "code">("closed");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(path: string, body: object) {
    setBusy(true);
    setError("");
    const res = await postJson(path, body);
    setBusy(false);
    if (!res.ok) setError(res.error);
    return res.ok;
  }

  if (step === "closed") {
    return (
      <button type="button" onClick={() => setStep("ask")} className="min-h-11 self-start text-sm text-muted underline">
        Delete my account
      </button>
    );
  }
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-rule p-4">
      <p className="text-base text-body">
        Your name, email, phone and birthday are erased, and your stamps and level are lost. This cannot be undone.
      </p>
      {step === "code" && (
        <form
          id="delete-account"
          onSubmit={(e) => {
            e.preventDefault();
            const code = String(new FormData(e.currentTarget).get("code"));
            void send("/api/member/delete", { code }).then((ok) => ok && router.replace("/"));
          }}
        >
          <label className="flex flex-col gap-1 text-sm text-muted">
            The 6-digit code we emailed you
            <input name="code" required inputMode="numeric" maxLength={6} autoComplete="one-time-code" className={authField} />
          </label>
        </form>
      )}
      <div className="flex flex-wrap gap-3">
        {step === "ask" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void send("/api/member/delete/request-code", {}).then((ok) => ok && setStep("code"))}
            className="min-h-11 rounded-md border border-[#8a2b1c] px-4 text-base text-[#8a2b1c]"
          >
            Email me a code
          </button>
        ) : (
          <button type="submit" form="delete-account" disabled={busy} className="min-h-11 rounded-md bg-[#8a2b1c] px-4 text-base text-white">
            Delete for good
          </button>
        )}
        <button type="button" onClick={() => setStep("closed")} className="min-h-11 rounded-md border border-rule px-4 text-base text-body">
          Keep my account
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-[#8a2b1c]">
          {error}
        </p>
      )}
    </section>
  );
}
