/** POST { memberId, benefitId, requestId }: a cashier hands over a level benefit. */
import { z } from "zod";
import { giveBenefit, type GiveResult } from "@/crm/rewards/benefits";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

const Body = z.object({ memberId: z.uuid(), benefitId: z.string().min(1).max(40), requestId: z.uuid() });

const ERRORS: Record<Exclude<GiveResult, "given" | "already_done">, string> = {
  already_used: "Already given this time. Don't give it again.",
  not_available: "This member can't have that benefit now.",
  not_confirmed: "Confirm their phone number first.",
  not_found: "No such member, or the account is blocked.",
};

export async function POST(request: Request) {
  return adminRoute(request, "cashier", async (admin, raw) => {
    const body = Body.safeParse(raw);
    if (!body.success) return json({ error: "Look the member up again." }, 400);
    const result = await giveBenefit(db(), admin, body.data);
    return result === "given" || result === "already_done" ? json({ ok: true }) : json({ error: ERRORS[result] }, 409);
  });
}
