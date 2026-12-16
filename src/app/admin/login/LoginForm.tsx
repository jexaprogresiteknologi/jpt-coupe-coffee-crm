"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

/** Two steps: email, then the 6-digit code that was emailed. */
export function LoginForm() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function post(path: string, body: object) {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: res.ok, error: data.error ?? "Something went wrong. Please try again." };
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    if (step === "email") {
      const r = await post("/api/auth/admin/request-code", { email });
      if (r.ok) setStep("code");
      else setError(r.error);
    } else {
      const r = await post("/api/auth/admin/verify", { email, code });
      if (r.ok) router.replace("/admin");
      else setError(r.error);
    }
    setBusy(false);
  }

  const field = "w-full rounded-md border border-rule bg-paper px-3 py-3 text-base text-ink outline-none focus:border-walnut";
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {step === "email" ? (
        <label className="flex flex-col gap-2 text-sm text-body">
          Email
          <input
            className={field}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
      ) : (
        <label className="flex flex-col gap-2 text-sm text-body">
          If that address belongs to an admin, a 6-digit code is on its way. Enter it here.
          <input
            className={`${field} font-mono tracking-[0.4em]`}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          />
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm text-caramel">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="rounded-md bg-walnut px-4 py-3 text-base text-cream disabled:opacity-60"
      >
        {step === "email" ? "Send code" : "Sign in"}
      </button>
      {step === "code" && (
        <button
          type="button"
          onClick={() => {
            setStep("email");
            setCode("");
            setError(null);
          }}
          className="text-sm text-muted underline"
        >
          Use a different email
        </button>
      )}
    </form>
  );
}
