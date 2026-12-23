/** GET: 200 when everything works, 503 otherwise. Says which part, and nothing about anyone. */
import { connection } from "next/server";
import { health } from "@/crm/health";
import { runchiseEnabled } from "@/crm/runchise";
import { db } from "@/db/client";
import { json } from "@/lib/http";

export async function GET() {
  await connection(); // always answered at request time
  const result = await health(db(), { runchiseOn: runchiseEnabled() });
  return json(result, result.ok ? 200 : 503);
}
