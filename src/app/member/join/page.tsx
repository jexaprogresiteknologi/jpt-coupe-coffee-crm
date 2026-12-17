import type { Metadata } from "next";
import Link from "next/link";
import { JoinForm } from "./JoinForm";

export const metadata: Metadata = { title: "Join" };

export default function MemberJoinPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6 py-12">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-muted">The Regulars</p>
        <h1 className="mt-2 font-serif text-4xl text-ink">Join The Regulars</h1>
        <p className="mt-2 text-base text-body">Collect a stamp with every drink. No password, just your email.</p>
      </div>
      <JoinForm />
      <p className="text-base text-body">
        Already a member?{" "}
        <Link href="/member/login" className="underline">
          Sign in
        </Link>
      </p>
    </main>
  );
}
