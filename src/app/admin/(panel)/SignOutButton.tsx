"use client";

import { useRouter } from "next/navigation";

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="self-start text-sm text-muted underline"
      onClick={async () => {
        await fetch("/api/auth/admin/logout", { method: "POST" });
        router.replace("/admin/login");
      }}
    >
      Sign out
    </button>
  );
}
