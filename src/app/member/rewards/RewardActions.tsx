"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { postJson } from "@/components/auth/form";

const button =
  "min-h-11 rounded-md bg-walnut px-4 text-base font-semibold text-cream hover:bg-walnut-dark hover:text-cream disabled:opacity-50";
const quiet = "min-h-11 rounded-md border border-rule px-4 text-base text-body disabled:opacity-50";

export function OpenCode({
  code,
  reward,
  stamps,
  inPos,
  closing,
  secondsLeft,
}: {
  code: string;
  reward: string;
  stamps: number;
  inPos: boolean;
  closing: boolean;
  secondsLeft: number;
}) {
  const router = useRouter();
  // Counted from the server's figure, so a phone with a wrong clock still shows the right time.
  const [left, setLeft] = useState(secondsLeft);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const started = Date.now();
    const tick = setInterval(() => setLeft(Math.max(0, secondsLeft - Math.floor((Date.now() - started) / 1000))), 1000);
    // Shows the code as used soon after the counter takes it.
    const refresh = setInterval(() => router.refresh(), 5000);
    return () => {
      clearInterval(tick);
      clearInterval(refresh);
    };
  }, [secondsLeft, router]);

  async function cancel() {
    setBusy(true);
    setError("");
    const res = await postJson("/api/member/reward", { action: "cancel" });
    setBusy(false);
    if (!res.ok) setError(res.error);
    router.refresh();
  }

  if (closing) {
    return (
      <section className="rounded-lg bg-tile p-4 text-base text-body">
        Closing your code. Your {stamps} stamps come back once the till confirms it can&apos;t be used.
      </section>
    );
  }
  return (
    <section className="flex flex-col items-center gap-3 rounded-xl border-2 border-walnut p-5 text-center">
      <p className="text-base text-body">{reward}</p>
      <p className="font-mono text-4xl font-semibold tracking-widest text-ink">{code}</p>
      <p className="text-base text-muted" aria-live="off">
        {left > 0 ? `Valid for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "Time is up"}
      </p>
      <p className="text-sm text-muted">
        {inPos ? "Ask the cashier to enter this as a promo code." : "Show this to the cashier."}
      </p>
      <button type="button" className={quiet} disabled={busy} onClick={() => void cancel()}>
        Cancel and keep my stamps
      </button>
      {error && (
        <p role="alert" className="text-sm text-[#8a2b1c]">
          {error}
        </p>
      )}
    </section>
  );
}

export function RewardList({
  rewards,
  stamps,
  locked,
}: {
  rewards: { id: string; name: string; stampCost: number }[];
  stamps: number;
  locked: boolean;
}) {
  const router = useRouter();
  const [asking, setAsking] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function open(rewardId: string) {
    setBusy(true);
    setError("");
    const res = await postJson("/api/member/reward", { action: "open", rewardId });
    setBusy(false);
    setAsking("");
    if (!res.ok) setError(res.error);
    router.refresh();
  }

  return (
    <section className="flex flex-col gap-3">
      {error && (
        <p role="alert" className="text-base text-[#8a2b1c]">
          {error}
        </p>
      )}
      <ul className="flex flex-col divide-y divide-rule">
        {rewards.map((reward) => {
          const missing = reward.stampCost - stamps;
          return (
            <li key={reward.id} className="flex flex-col gap-3 py-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-lg text-ink">{reward.name}</p>
                  <p className="text-sm text-muted">
                    {reward.stampCost} stamps{missing > 0 ? ` · ${missing} to go` : ""}
                  </p>
                </div>
                {asking !== reward.id && (
                  <button type="button" className={button} disabled={busy || locked || missing > 0} onClick={() => setAsking(reward.id)}>
                    Redeem
                  </button>
                )}
              </div>
              {asking === reward.id && (
                <div className="flex flex-col gap-3 rounded-lg bg-tile p-4">
                  <p className="text-base text-body">
                    Use {reward.stampCost} stamps? Do this at the counter: the code lasts a few minutes.
                  </p>
                  <div className="flex gap-3">
                    <button type="button" className={button} disabled={busy} onClick={() => void open(reward.id)}>
                      {busy ? "One moment…" : "Yes, get my code"}
                    </button>
                    <button type="button" className={quiet} disabled={busy} onClick={() => setAsking("")}>
                      Not now
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
