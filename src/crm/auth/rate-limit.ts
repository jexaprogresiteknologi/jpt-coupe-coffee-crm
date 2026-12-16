import type { Db } from "@/db/client";
import { sha256 } from "./secret";

/** A limiter key like `login:ip:<hash>`. The value is hashed so addresses and emails are not stored. */
export function rateKey(scope: string, value: string): string {
  return `${scope}:${sha256(value.toLowerCase())}`;
}

/**
 * Counts a hit and says whether it is within the limit (at most `limit` hits in the last
 * `windowSeconds`). Stored in the database so every web process shares the count.
 */
export async function allow(
  db: Db,
  input: { orgId: string; key: string; limit: number; windowSeconds: number },
): Promise<boolean> {
  const [row] = await db`
    with hit as (insert into rate_limit_hits (org_id, key) values (${input.orgId}, ${input.key}))
    select count(*)::int + 1 as n from rate_limit_hits
    where org_id = ${input.orgId} and key = ${input.key}
      and hit_at > now() - make_interval(secs => ${input.windowSeconds})`;
  return (row.n as number) <= input.limit;
}
