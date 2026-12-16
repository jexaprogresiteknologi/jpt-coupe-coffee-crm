/** Creates a fresh test database and applies the migrations once per test run. */
import path from "node:path";
import { createDb } from "@/db/client";
import { migrate } from "@/db/migrate";
import { TEST_ADMIN_URL, TEST_APP_PASSWORD, TEST_DB_NAME, TEST_OWNER_URL } from "./env";

export default async function setup() {
  const admin = createDb(TEST_ADMIN_URL, { max: 1 });
  try {
    await admin`select 1`;
  } catch (err) {
    await admin.end({ timeout: 1 }).catch(() => {});
    throw new Error(
      "Test database is not reachable. Start it with: docker compose --profile test up -d --wait db-test\n" +
        (err instanceof Error ? err.message : String(err)),
    );
  }
  await admin.unsafe(`drop database if exists ${TEST_DB_NAME} with (force)`);
  await admin.unsafe(`create database ${TEST_DB_NAME}`);
  await admin.end({ timeout: 5 });

  const owner = createDb(TEST_OWNER_URL, { max: 2 });
  try {
    await migrate(owner, {
      dir: path.resolve(__dirname, "../db/migrations"),
      appPassword: TEST_APP_PASSWORD,
    });
  } finally {
    await owner.end({ timeout: 5 });
  }
}
