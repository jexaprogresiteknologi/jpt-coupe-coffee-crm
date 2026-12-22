/** POST { delta, reason, note?, adjustmentId }: adds or removes stamps. Staff have a limit. */
import { z } from "zod";
import { ADJUST_REASONS, adjustStamps } from "@/crm/admin/members";
import { db } from "@/db/client";
import { adminRoute } from "@/lib/admin-api";
import { json } from "@/lib/http";

const Body = z.object({
  delta: z.number().int().min(-1000).max(1000).refine((n) => n !== 0),
  reason: z.enum(ADJUST_REASONS),
  note: z.string().trim().max(200).optional(),
  /** One per form, so a double click writes once. */
  adjustmentId: z.uuid(),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(request, "staff", async (admin, raw) => {
    const id = z.uuid().safeParse((await params).id);
    const body = Body.safeParse(raw);
    if (!id.success) return json({ error: "No such member." }, 404);
    if (!body.success) return json({ error: "Enter a number of stamps other than 0 and pick a reason." }, 400);
    const result = await adjustStamps(db(), admin, id.data, body.data);
    switch (result) {
      case "not_found":
        return json({ error: "No such member." }, 404);
      case "over_limit":
        return json({ error: "That is more than staff can change at once. Ask an owner." }, 403);
      case "below_zero":
        return json({ error: "The member doesn't have that many stamps." }, 409);
      default:
        return json({ ok: true });
    }
  });
}
