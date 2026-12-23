"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authField, postJson } from "@/components/auth/form";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

type Step = "details" | "code";

/** Step 1: details and consents, which also emails a code. Step 2: the code, which creates the card. */
export function JoinForm() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("details");
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    birthMonth: "",
    birthDay: "",
    acceptTerms: false,
    marketingEmail: false,
    marketingWhatsapp: false,
    trap: "",
  });
  const [code, setCode] = useState("");
  const [error, setError] = useState<{ message: string; reason?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [resent, setResent] = useState(false);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function sendCode() {
    return postJson("/api/auth/register/request-code", { email: form.email, trap: form.trap });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    if (step === "details") {
      if (!form.acceptTerms) {
        setError({ message: "Please agree to the program terms and privacy notice to join." });
      } else {
        const r = await sendCode();
        if (r.ok) setStep("code");
        else setError({ message: r.error });
      }
    } else {
      const r = await postJson("/api/auth/register", {
        email: form.email,
        code,
        name: form.name,
        phone: form.phone,
        birthMonth: form.birthMonth ? Number(form.birthMonth) : null,
        birthDay: form.birthDay ? Number(form.birthDay) : null,
        acceptTerms: form.acceptTerms,
        marketingEmail: form.marketingEmail,
        marketingWhatsapp: form.marketingWhatsapp,
        trap: form.trap,
      });
      if (r.ok) {
        router.replace("/member");
      } else {
        setError({ message: r.error, reason: r.reason });
        // A problem with the details, not the code: take them back to fix it. The code stays valid.
        if (r.field && !["code", "form"].includes(r.field)) setStep("details");
      }
    }
    setBusy(false);
  }

  const label = "flex flex-col gap-2 text-base text-body";
  const check = "mt-1 size-5 shrink-0 accent-walnut";

  if (step === "code") {
    return (
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={label}>
          We sent a 6-digit code to {form.email}. Enter it to finish joining.
          <input
            className={`${authField} font-mono tracking-[0.4em]`}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          />
        </label>
        <ErrorMessage error={error} />
        <button type="submit" disabled={busy} className="min-h-11 rounded-md bg-walnut px-4 py-3 text-base text-cream disabled:opacity-60">
          Create my card
        </button>
        <div className="flex flex-wrap gap-x-6">
          <button
            type="button"
            className="min-h-11 text-base text-muted underline"
            onClick={async () => {
              setError(null);
              const r = await sendCode();
              if (r.ok) setResent(true);
              else setError({ message: r.error });
            }}
          >
            {resent ? "Sent again" : "Send the code again"}
          </button>
          <button
            type="button"
            className="min-h-11 text-base text-muted underline"
            onClick={() => {
              setStep("details");
              setCode("");
              setError(null);
            }}
          >
            Change my details
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <label className={label}>
        Name
        <input
          className={authField}
          autoComplete="name"
          required
          maxLength={80}
          value={form.name}
          onChange={(e) => set("name", e.target.value)}
        />
      </label>
      <label className={label}>
        Email
        <input
          className={authField}
          type="email"
          autoComplete="email"
          required
          value={form.email}
          onChange={(e) => set("email", e.target.value)}
        />
      </label>
      <label className={label}>
        WhatsApp number
        <input
          className={authField}
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          placeholder="0812 3456 7890"
          required
          value={form.phone}
          onChange={(e) => set("phone", e.target.value)}
        />
        <span className="text-sm text-muted">The cashier finds your card with this number.</span>
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-base text-body">Birthday (optional, for a treat in your birthday month)</legend>
        <div className="flex gap-3">
          <label className="flex-1">
            <span className="sr-only">Birthday month</span>
            <select className={authField} value={form.birthMonth} onChange={(e) => set("birthMonth", e.target.value)}>
              <option value="">Month</option>
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <label className="w-28">
            <span className="sr-only">Birthday day</span>
            <select className={authField} value={form.birthDay} onChange={(e) => set("birthDay", e.target.value)}>
              <option value="">Day</option>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
        </div>
      </fieldset>

      {/* Honeypot: people never see or fill this, bots usually do. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Leave this empty
          <input tabIndex={-1} autoComplete="off" value={form.trap} onChange={(e) => set("trap", e.target.value)} />
        </label>
      </div>

      <div className="flex flex-col gap-3">
        <label className="flex min-h-11 items-start gap-3 text-base text-body">
          <input type="checkbox" className={check} checked={form.acceptTerms} onChange={(e) => set("acceptTerms", e.target.checked)} />
          <span>
            I agree to the{" "}
            <Link href="/terms" target="_blank" className="underline">
              program terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" target="_blank" className="underline">
              privacy notice
            </Link>
            .
          </span>
        </label>
        <label className="flex min-h-11 items-start gap-3 text-base text-body">
          <input type="checkbox" className={check} checked={form.marketingEmail} onChange={(e) => set("marketingEmail", e.target.checked)} />
          <span>Send me offers and news by email. (Optional)</span>
        </label>
        <label className="flex min-h-11 items-start gap-3 text-base text-body">
          <input type="checkbox" className={check} checked={form.marketingWhatsapp} onChange={(e) => set("marketingWhatsapp", e.target.checked)} />
          <span>Send me offers and news by WhatsApp. (Optional)</span>
        </label>
      </div>

      <ErrorMessage error={error} />
      <button type="submit" disabled={busy} className="min-h-11 rounded-md bg-walnut px-4 py-3 text-base text-cream disabled:opacity-60">
        Send my code
      </button>
    </form>
  );
}

function ErrorMessage({ error }: { error: { message: string; reason?: string } | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-base text-caramel">
      {error.message}{" "}
      {error.reason === "email_taken" && (
        <Link href="/member/login" className="underline">
          Sign in
        </Link>
      )}
    </p>
  );
}
