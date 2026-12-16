import type { Queryable } from "@/db/client";

let cached: string | undefined;

/**
 * The organisation this deployment serves. v1 has exactly one, created by a setup command
 * (`npm run db:seed` in development, `npm run admin:create-owner` in production). Null until it exists.
 */
export async function getOrgId(db: Queryable): Promise<string | null> {
  if (cached) return cached;
  const [row] = await db`select id from orgs order by created_at, id limit 1`;
  if (row) cached = row.id as string;
  return cached ?? null;
}

/** For tests. */
export function resetOrgCache() {
  cached = undefined;
}
