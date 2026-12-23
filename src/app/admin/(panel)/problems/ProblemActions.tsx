"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { field, quietButton } from "@/components/admin/ui";
import { postJson } from "@/components/auth/form";

function usePost() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(path: string, body: object) {
    setBusy(true);
    setError("");
    const res = await postJson(path, body);
    setBusy(false);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }
  return { send, error, busy };
}

const Problem = ({ error }: { error: string }) =>
  error ? (
    <p role="alert" className="text-sm text-[#8a2b1c]">
      {error}
    </p>
  ) : null;

export function ResolveForm({ id }: { id: string }) {
  const { send, error, busy } = usePost();
  return (
    <form
      className="flex flex-col items-start gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void send(`/api/admin/problems/${id}`, { note: String(new FormData(e.currentTarget).get("note") ?? "") });
      }}
    >
      <input name="note" maxLength={200} aria-label="What you did" placeholder="What you did (optional)" className={field} />
      <button type="submit" disabled={busy} className={quietButton}>
        Mark as done
      </button>
      <Problem error={error} />
    </form>
  );
}

export function LinkChoice({ memberId, customerIds }: { memberId: string; customerIds: number[] }) {
  const { send, error, busy } = usePost();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {customerIds.map((customerId) => (
        <button
          key={customerId}
          type="button"
          disabled={busy}
          className={quietButton}
          onClick={() => void send(`/api/admin/members/${memberId}/relink`, { customerId })}
        >
          Use customer {customerId}
        </button>
      ))}
      <Problem error={error} />
    </div>
  );
}
