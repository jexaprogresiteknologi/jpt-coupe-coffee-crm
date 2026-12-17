import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_POLICY } from "@/crm/auth/sessions";
import { authenticateMember, type MemberIdentity } from "@/crm/members";
import { db } from "@/db/client";

/** The signed-in member, or a redirect to the sign-in screen. Call it from every member page. */
export const requireMember = cache(async (): Promise<MemberIdentity> => {
  const token = (await cookies()).get(SESSION_POLICY.member.cookie)?.value;
  const member = await authenticateMember(db(), token);
  if (!member) redirect("/member/login");
  return member;
});
