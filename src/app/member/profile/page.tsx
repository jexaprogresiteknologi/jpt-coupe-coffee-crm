import Link from "next/link";
import { Suspense } from "react";
import { Loading, MemberShell } from "@/components/member/MemberShell";
import { getProfile } from "@/crm/members/profile";
import { db } from "@/db/client";
import { date } from "@/lib/format";
import { requireMember } from "@/lib/member-auth";
import { outletTimezone } from "@/lib/timezone";
import { SignOutButton } from "../SignOutButton";
import { DeleteAccount } from "./DeleteAccount";
import { ProfileForm } from "./ProfileForm";

export const metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <MemberShell current="/member/profile">
      <Suspense fallback={<Loading />}>
        <Details />
      </Suspense>
    </MemberShell>
  );
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

async function Details() {
  const member = await requireMember();
  const [profile, timezone] = await Promise.all([
    getProfile(db(), { orgId: member.orgId, memberId: member.id }),
    outletTimezone(member.orgId),
  ]);
  const facts = [
    ["Email", profile.email],
    ["Phone", profile.phone],
    ["Birthday", profile.birthMonth && profile.birthDay ? `${profile.birthDay} ${MONTHS[profile.birthMonth - 1]}` : "Not given"],
    ["Member since", date(profile.joinedAt, timezone)],
  ];
  return (
    <>
      <h1 className="font-serif text-4xl text-ink">Profile</h1>
      <ProfileForm name={profile.name} marketingEmail={profile.marketingEmailOk} marketingWhatsapp={profile.marketingWaOk} />
      <dl className="divide-y divide-rule">
        {facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 py-3 text-base">
            <dt className="text-muted">{label}</dt>
            <dd className="break-all text-right text-body">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted">To change your email, phone or birthday, ask us at the counter.</p>
      <SignOutButton />
      <p className="flex flex-wrap gap-4 text-sm text-muted">
        <Link href="/terms" className="underline">
          Program terms
        </Link>
        <Link href="/privacy" className="underline">
          Privacy notice
        </Link>
      </p>
      <DeleteAccount />
    </>
  );
}
