"use client";

import { useRouter } from "next/navigation";

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="min-h-11 text-base text-muted underline"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        router.replace("/member/login");
      }}
    >
      Sign out
    </button>
  );
}
