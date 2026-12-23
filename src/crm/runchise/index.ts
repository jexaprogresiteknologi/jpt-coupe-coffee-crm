/**
 * The only module that talks to Runchise (CLAUDE.md).
 *
 * Two switches, on purpose. With RUNCHISE_API_KEY alone, only the read-only check command works. The
 * app writes to Runchise and awards stamps only when RUNCHISE_ENABLED=true as well.
 */
import type { Db } from "@/db/client";
import { errorText, log } from "../log";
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

/** What the settings say, for the admin status page. Never the key itself. */
export function runchiseStatus(env: RunchiseEnv = process.env) {
  return {
    enabled: runchiseEnabled(env),
    hasKey: Boolean(env.RUNCHISE_API_KEY),
    switchedOn: env.RUNCHISE_ENABLED === "true",
    mode: syncMode(env),
  };
}

/** For a person at the screen: works before switching on, and fails quickly instead of backing off. */
function apiForPerson(db: Db, orgId: string, env: RunchiseEnv, send: typeof fetch) {
  return createApi(
    createClient({
      apiKey: env.RUNCHISE_API_KEY!,
      baseUrl: env.RUNCHISE_BASE_URL || undefined,
      limiter: databaseLimiter(db, orgId),
      log,
      fetch: send,
      sleep: async () => {
        throw new Error("Runchise is busy or not answering. Try again in a minute.");
      },
    }),
  );
}

/** One read-only request, to show whether the key and outlet work. */
export async function testConnection(
  db: Db,
  orgId: string,
  env: RunchiseEnv = process.env,
  send: typeof fetch = fetch,
): Promise<{ ok: boolean; message: string }> {
  if (!env.RUNCHISE_API_KEY) return { ok: false, message: "No API key is set on the server." };
  const location = await locationId(db, orgId, env);
  if (!location) return { ok: false, message: "No outlet (location id) is set on the server." };
  const day = new Date().toISOString().slice(0, 10);
  try {
    await apiForPerson(db, orgId, env, send).listVoidSales({ locationId: location, startDate: day, endDate: day, page: 1 });
    return { ok: true, message: "Runchise answered. The key and outlet work." };
  } catch (err) {
    return { ok: false, message: errorText(err) };
  }
}

/** Product categories, for choosing which drinks earn stamps. Read-only. */
export async function listCategories(
  db: Db,
  orgId: string,
  env: RunchiseEnv = process.env,
  send: typeof fetch = fetch,
): Promise<{ ok: true; categories: { id: number; name: string }[] } | { ok: false; message: string }> {
  if (!env.RUNCHISE_API_KEY) return { ok: false, message: "No API key is set on the server. Type the category ids instead." };
  try {
    return { ok: true, categories: await apiForPerson(db, orgId, env, send).listCategories() };
  } catch (err) {
    return { ok: false, message: errorText(err) };
  }
}
