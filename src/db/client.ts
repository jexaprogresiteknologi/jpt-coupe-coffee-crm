/**
 * Database access. No React or Next imports: used by route handlers, the worker and the CLI tools.
 *
 * The web and worker processes connect with DATABASE_URL as the restricted app role. Only the
 * migrator uses the owner URL (see migrate.ts).
 */
import postgres, { type Sql, type TransactionSql } from "postgres";

export type Db = Sql;
/** The pool or an open transaction: what functions that run queries accept. */
export type Queryable = Sql | TransactionSql;

export function createDb(url: string, options: { max?: number } = {}): Db {
  return postgres(url, {
    max: options.max ?? 10,
    idle_timeout: 30,
    connect_timeout: 10,
    // Parameters and queries are not logged; query text can carry personal data in error traces.
    onnotice: () => {},
  });
}

let shared: Db | undefined;

/** The process-wide pool, created on first use from DATABASE_URL. */
export function db(): Db {
  if (!shared) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    shared = createDb(url);
  }
  return shared;
}

export async function closeDb(): Promise<void> {
  const current = shared;
  shared = undefined;
  await current?.end({ timeout: 5 });
}
