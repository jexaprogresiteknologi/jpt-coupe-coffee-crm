/** POST { action: "open", rewardId } | { action: "cancel" }: the member's own reward code. */
import { z } from "zod";
import { cancelCode, openCode, type OpenResult } from "@/crm/rewards/codes";
import { promoIssuer } from "@/crm/rewards/pos";
import { db } from "@/db/client";
import { json } from "@/lib/http";
import { memberRoute } from "@/lib/member-api";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("open"), rewardId: z.uuid() }),
  z.object({ action: z.literal("cancel") }),
]);

const ERRORS: Record<Exclude<OpenResult["status"], "opened">, string> = {
  not_member: "This account can't redeem. Please ask us at the counter.",
  not_confirmed: "Confirm your phone number first.",
  no_reward: "That reward isn't offered any more.",
  not_enough: "You don't have enough stamps yet.",
  already_open: "You already have a code. Use or cancel it first.",
  failed: "We couldn't make a code just now. Try again in a moment.",
};

export async function POST(request: Request) {
  return memberRoute(request, async (member, raw) => {
    const body = Body.safeParse(raw);
    if (!body.success) return json({ error: "Please reload the page and try again." }, 400);
    const who = { orgId: member.orgId, memberId: member.id };

    const issuer = await promoIssuer(db(), member.orgId);
    if (body.data.action === "cancel") {
      const result = await cancelCode(db(), who, { issuer });
      if (result === "used") return json({ error: "That code was already used." }, 409);
      return json({ ok: true, waiting: result === "waiting" });
    }
    const result = await openCode(db(), who, body.data.rewardId, { issuer });
    return result.status === "opened" ? json({ ok: true }) : json({ error: ERRORS[result.status] }, 409);
  });
}
