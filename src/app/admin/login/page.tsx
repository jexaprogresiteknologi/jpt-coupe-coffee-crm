import type { Metadata } from "next";
import { CodeSignInForm } from "@/components/auth/CodeSignInForm";

export const metadata: Metadata = { title: "Admin sign-in", robots: { index: false, follow: false } };

export default function AdminLoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6 py-12">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-muted">The Regulars</p>
        <h1 className="mt-2 font-serif text-4xl text-ink">Admin sign-in</h1>
      </div>
      <CodeSignInForm
        requestPath="/api/auth/admin/request-code"
        verifyPath="/api/auth/admin/verify"
        successPath="/admin"
        codeHint="If that address belongs to an admin, a 6-digit code is on its way. Enter it here."
      />
    </main>
  );
}
