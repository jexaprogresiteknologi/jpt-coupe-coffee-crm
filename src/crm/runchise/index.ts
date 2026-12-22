/**
 * The only module that talks to Runchise (CLAUDE.md).
 *
 * Two switches, on purpose. With RUNCHISE_API_KEY alone, only the read-only check command works. The
 * app writes to Runchise and awards stamps only when RUNCHISE_ENABLED=true as well.
 */
import type { Db } from "@/db/client";
import { log } from "../log";
import { createApi, type RunchiseApi } from "./api";
import { createClient } from "./client";
import { databaseLimiter } from "./limiter";

export type RunchiseEnv = Record<string, string | undefined>;

export function runchiseEnabled(env: RunchiseEnv = process.env): boolean {
  return env.RUNCHISE_ENABLED === "true" && Boolean(env.RUNCHISE_API_KEY);
}

/** `by_sale` reads all sales; `by_member` is the backup that asks per member (ADR 0006). */
export function syncMode(env: RunchiseEnv = process.env): "by_sale" | "by_member" {
  return env.RUNCHISE_SYNC_MODE === "by_member" ? "by_member" : "by_sale";
}

/** The outlet: RUNCHISE_LOCATION_ID, else the organisation's setting. */
export async function locationId(db: Db, orgId: string, env: RunchiseEnv = process.env): Promise<number | null> {
  if (env.RUNCHISE_LOCATION_ID) {
    const value = Number(env.RUNCHISE_LOCATION_ID);
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  const [row] = await db`select runchise_location_id from settings where org_id = ${orgId}`;
  return row?.runchise_location_id ? Number(row.runchise_location_id) : null;
}

export type Runchise = { api: RunchiseApi; locationId: number };

/** Null when switched off or incomplete. */
export async function connectRunchise(db: Db, orgId: string, env: RunchiseEnv = process.env): Promise<Runchise | null> {
  if (!runchiseEnabled(env)) return null;
  const location = await locationId(db, orgId, env);
  if (!location) {
    log.warn("runchise is enabled but no location id is set");
    return null;
  }
  const client = createClient({
    apiKey: env.RUNCHISE_API_KEY!,
    baseUrl: env.RUNCHISE_BASE_URL || undefined,
    limiter: databaseLimiter(db, orgId),
    log,
  });
  return { api: createApi(client), locationId: location };
}
