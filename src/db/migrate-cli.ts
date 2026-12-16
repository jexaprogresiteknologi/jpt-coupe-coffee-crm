/**
 * Entry point for `npm run db:migrate` and the `migrate` service in docker-compose.
 * Env: MIGRATE_DATABASE_URL (owner), APP_DB_PASSWORD, MIGRATIONS_DIR (default: ./migrations next to
 * the bundle in Docker, src/db/migrations in development).
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { createDb } from "./client";
import { migrate } from "./migrate";

async function main() {
  const url = process.env.MIGRATE_DATABASE_URL;
  if (!url) throw new Error("MIGRATE_DATABASE_URL is not set");
  const dir =
    process.env.MIGRATIONS_DIR ??
    [path.resolve("migrations"), path.resolve("src/db/migrations")].find((d) => existsSync(d));
  if (!dir) throw new Error("No migrations directory found; set MIGRATIONS_DIR");

  const sql = createDb(url, { max: 2 });
  try {
    const applied = await migrate(sql, {
      dir,
      appPassword: process.env.APP_DB_PASSWORD,
      log: (m) => console.info(`[migrate] ${m}`),
    });
    console.info(`[migrate] done, ${applied.length} applied`);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error("[migrate] failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
