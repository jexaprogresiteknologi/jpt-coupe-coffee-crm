"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authField, postJson } from "./form";

type Props = {
  /** POST { email } here to send the code. */
  requestPath: string;
  /** POST { email, code } here; a 200 opens the session. */
  verifyPath: string;
  /** Where to go once signed in. */
  successPath: string;
  /** What the code step says. */
  codeHint: string;
};

/** Two steps: email, then the 6-digit code that was emailed. Used by member and admin sign-in. */
export function CodeSignInForm({ requestPath, verifyPath, successPath, codeHint }: Props) {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    if (step === "email") {
      const r = await postJson(requestPath, { email });
      if (r.ok) setStep("code");
      else setError(r.error);
    } else {
      const r = await postJson(verifyPath, { email, code });
      if (r.ok) router.replace(successPath);
      else setError(r.error);
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {step === "email" ? (
        <label className="flex flex-col gap-2 text-base text-body">
          Email
          <input
            className={authField}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
      ) : (
        <label className="flex flex-col gap-2 text-base text-body">
          {codeHint}
          <input
            className={`${authField} font-mono tracking-[0.4em]`}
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
        <p role="alert" className="text-base text-caramel">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="min-h-11 rounded-md bg-walnut px-4 py-3 text-base text-cream disabled:opacity-60"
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
          className="min-h-11 text-base text-muted underline"
        >
          Use a different email
        </button>
      )}
    </form>
  );
}
