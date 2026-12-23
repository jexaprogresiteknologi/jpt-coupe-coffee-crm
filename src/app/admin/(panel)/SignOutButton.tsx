"use client";

import { useRouter } from "next/navigation";

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="min-h-10 shrink-0 text-sm text-sand underline hover:text-cream"
      onClick={async () => {
        await fetch("/api/auth/admin/logout", { method: "POST" });
        router.replace("/admin/login");
      }}
    >
      Sign out
    </button>
  );
}
