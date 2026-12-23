"use client";

import { useState } from "react";
import { primaryButton } from "@/components/admin/ui";
import { postJson } from "@/components/auth/form";

export function TestButton() {
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function test() {
    setBusy(true);
    setResult(null);
    const res = await postJson("/api/admin/integration/test", {});
    setBusy(false);
    setResult(res.ok ? (res.data as { ok: boolean; message: string }) : { ok: false, message: res.error });
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <button type="button" disabled={busy} onClick={() => void test()} className={primaryButton}>
        {busy ? "Testing…" : "Test now"}
      </button>
      {result && (
        <p role="status" className={`text-sm ${result.ok ? "text-body" : "text-[#8a2b1c]"}`}>
          {result.message}
        </p>
      )}
    </div>
  );
}
