/**
 * POST from Runchise about a sale. The webhooks are not signed (docs/runchise-api-reference.md), so the
 * address carries a secret and the body is only a hint: the sale is read again through the API.
 */
import { after } from "next/server";
import { z } from "zod";
import { safeEqual } from "@/crm/auth/secret";
import { errorText, log } from "@/crm/log";
import { getOrgId } from "@/crm/org";
import { markUsedFromSales } from "@/crm/rewards/pos";
import { connectRunchise } from "@/crm/runchise";
import { readSale } from "@/crm/sync/sales";
import { db } from "@/db/client";
import { json } from "@/lib/http";

const Body = z.looseObject({
  type: z.string(),
  data: z.looseObject({ id: z.union([z.number().int(), z.string().regex(/^[\w-]{1,64}$/)]) }),
});

export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const secret = process.env.RUNCHISE_WEBHOOK_TOKEN ?? "";
  const { token } = await ctx.params;
  // A short secret is as good as none.
  if (secret.length < 24 || !safeEqual(token, secret)) return json({ error: "Not found" }, 404);

  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success || body.data.type !== "sale_transaction") return json({ ok: true, ignored: true });
  const saleId = String(body.data.data.id);

  after(async () => {
    try {
      const sql = db();
      const orgId = await getOrgId(sql);
      const runchise = orgId ? await connectRunchise(sql, orgId) : null;
      if (!orgId || !runchise) return;
      await readSale(sql, runchise, orgId, saleId);
      await markUsedFromSales(sql, orgId);
    } catch (err) {
      // The regular sync reads it anyway.
      log.warn("webhook sale not read", { error: errorText(err) });
    }
  });
  return json({ ok: true });
}
