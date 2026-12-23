/** GET: whether this web server and its database answer. For the container's own health check. */
import { connection } from "next/server";
import { db } from "@/db/client";
import { json } from "@/lib/http";

export async function GET() {
  await connection();
  try {
    await db()`select 1`;
    return json({ ok: true });
  } catch {
    return json({ ok: false }, 503);
  }
}
