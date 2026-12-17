import type { Metadata } from "next";
import Link from "next/link";
import { CodeSignInForm } from "@/components/auth/CodeSignInForm";

export const metadata: Metadata = { title: "Sign in" };

export default function MemberLoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6 py-12">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-muted">The Regulars</p>
        <h1 className="mt-2 font-serif text-4xl text-ink">Welcome back</h1>
        <p className="mt-2 text-base text-body">Sign in with your email. We&apos;ll send you a code, no password needed.</p>
      </div>
      <CodeSignInForm
        requestPath="/api/auth/request-code"
        verifyPath="/api/auth/verify"
        successPath="/member"
        codeHint="If that email has a membership, a 6-digit code is on its way. Enter it here."
      />
      <p className="text-base text-body">
        New here?{" "}
        <Link href="/member/join" className="underline">
          Join The Regulars
        </Link>
      </p>
    </main>
  );
}
