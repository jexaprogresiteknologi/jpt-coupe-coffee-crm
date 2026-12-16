/**
 * Migration runner (ADR 0002). Plain SQL files, applied in name order, one transaction each,
 * guarded by a session advisory lock. Runs as the database owner.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Db } from "./client";

export const APP_ROLE = "crm_app";
const LOCK_KEY = 727_001;

export type MigrateOptions = {
  /** Directory holding the numbered .sql files. */
  dir: string;
  /** Password for the app role. Without it the role must already exist. */
  appPassword?: string;
  log?: (message: string) => void;
};

function quoteLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

async function ensureAppRole(sql: Db, password: string | undefined) {
  const [row] = await sql`select 1 as found from pg_roles where rolname = ${APP_ROLE}`;
  if (!row) {
    if (!password) throw new Error(`Role ${APP_ROLE} does not exist and APP_DB_PASSWORD is not set`);
    await sql.unsafe(`create role ${APP_ROLE} login password ${quoteLiteral(password)}`);
  } else if (password) {
    await sql.unsafe(`alter role ${APP_ROLE} login password ${quoteLiteral(password)}`);
  }
}

/** Applies pending migrations. Returns the names applied by this call. */
export async function migrate(sql: Db, options: MigrateOptions): Promise<string[]> {
  const log = options.log ?? (() => {});
  const files = (await readdir(options.dir)).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();

  const lock = await sql.reserve();
  try {
    await lock`select pg_advisory_lock(${LOCK_KEY})`;
    await ensureAppRole(sql, options.appPassword);
    await sql`create table if not exists schema_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    )`;
    const done = new Set((await sql`select name from schema_migrations`).map((r) => r.name as string));

    const applied: string[] = [];
    for (const file of files) {
      if (done.has(file)) continue;
      const content = await readFile(path.join(options.dir, file), "utf8");
      await sql.begin(async (tx) => {
        await tx.unsafe(content);
        await tx`insert into schema_migrations (name) values (${file})`;
      });
      log(`applied ${file}`);
      applied.push(file);
    }
    return applied;
  } finally {
    await lock`select pg_advisory_unlock(${LOCK_KEY})`.catch(() => {});
    lock.release();
  }
}
