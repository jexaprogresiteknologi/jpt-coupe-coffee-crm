/** POST { code }: a cashier takes a member's reward code. */
import { z } from "zod";
import { redeemAtCounter, type RedeemResult } from "@/crm/rewards/codes";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

const Body = z.object({ code: z.string().min(1).max(20) });

const ERRORS: Record<Exclude<RedeemResult["status"], "redeemed">, string> = {
  not_found: "No such code. Check it with the member.",
  already_used: "This code was already used. Don't give the reward again.",
  expired: "This code ran out. Ask the member to make a new one.",
  use_in_pos: "Enter this code in the Runchise cashier app, not here.",
  blocked: "This account is blocked.",
};

export async function POST(request: Request) {
  return adminRoute(request, "cashier", async (admin, raw) => {
    const body = Body.safeParse(raw);
    if (!body.success) return json({ error: ERRORS.not_found }, 400);
    const result = await redeemAtCounter(db(), admin, body.data.code);
    return result.status === "redeemed" ? json(result) : json({ error: ERRORS[result.status] }, 409);
  });
}
