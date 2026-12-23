/** POST { m, t }: stops marketing email for one member. The signed link is the proof. */
import { z } from "zod";
import { errorText, log } from "@/crm/log";
import { unsubscribeEmail } from "@/crm/messaging/unsubscribe";
import { db } from "@/db/client";
import { json, sameOrigin } from "@/lib/http";

const Body = z.object({ m: z.uuid(), t: z.string().min(1).max(128) });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Forbidden" }, 403);
  const body = Body.safeParse(await request.json().catch(() => null));
  try {
    if (body.success && (await unsubscribeEmail(db(), body.data.m, body.data.t))) return json({ ok: true });
    return json({ error: "That link doesn't work. You can change this on your profile page." }, 400);
  } catch (err) {
    log.error("unsubscribe failed", { error: errorText(err) });
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
