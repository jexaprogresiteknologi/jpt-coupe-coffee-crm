import { Suspense } from "react";
import { balance } from "@/crm/ledger";
import { db } from "@/db/client";
import { requireMember } from "@/lib/member-auth";
import { SignOutButton } from "./SignOutButton";

export default function MemberHomePage() {
  // The session is read at request time, so the page streams in behind Suspense.
  return (
    <Suspense fallback={<p className="p-6 text-base text-muted">Loading…</p>}>
      <Card />
    </Suspense>
  );
}

/**
 * Minimal signed-in landing. The full card (steel design, QR, recent activity) is task E-02.
 * Stamps shown are the ledger balance, never below zero (docs/crm/04-member-app.md).
 */
async function Card() {
  const member = await requireMember();
  const stamps = Math.max(0, await balance(db(), { orgId: member.orgId, memberId: member.id }));
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6 py-12">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-muted">
          The Regulars · Nº {String(member.memberNo).padStart(4, "0")}
        </p>
        <h1 className="mt-2 font-serif text-4xl text-ink">Hi, {member.name.split(/\s+/)[0]}</h1>
      </div>
      <div className="rounded-lg bg-tile p-6">
        <p className="font-mono text-xs uppercase tracking-widest text-muted">Stamps</p>
        <p className="mt-1 font-serif text-6xl text-ink">{stamps}</p>
      </div>
      {!member.linked && (
        <p className="text-base text-body">Your card will be ready at the counter shortly.</p>
      )}
      <SignOutButton />
    </main>
  );
}
