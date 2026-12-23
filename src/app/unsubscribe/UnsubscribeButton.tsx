"use client";

import { useState } from "react";
import { postJson } from "@/components/auth/form";

export function UnsubscribeButton({ m, t }: { m: string; t: string }) {
  const [state, setState] = useState<{ done: boolean; error: string }>({ done: false, error: "" });

  async function stop() {
    const res = await postJson("/api/unsubscribe", { m, t });
    setState({ done: res.ok, error: res.ok ? "" : res.error });
  }

  if (state.done) return <p role="status" className="text-base text-body">Done. You won&apos;t get offers by email.</p>;
  return (
    <div className="flex flex-col gap-3">
      <button type="button" onClick={() => void stop()} className="min-h-11 rounded-md bg-walnut px-4 text-base text-cream">
        Stop offers
      </button>
      {state.error && (
        <p role="alert" className="text-base text-[#8a2b1c]">
          {state.error}
        </p>
      )}
    </div>
  );
}
