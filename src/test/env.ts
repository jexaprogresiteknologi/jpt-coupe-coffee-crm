/** Connection details for the throwaway test database (docker compose --profile test, db-test). */
const host = process.env.TEST_DB_HOST ?? "127.0.0.1";
const port = process.env.TEST_DB_PORT ?? "55432";

export const TEST_DB_NAME = "crm_test";
export const TEST_APP_PASSWORD = "test_app_password";
export const TEST_ADMIN_URL = `postgres://crm_owner:test@${host}:${port}/postgres`;
export const TEST_OWNER_URL = `postgres://crm_owner:test@${host}:${port}/${TEST_DB_NAME}`;
export const TEST_APP_URL = `postgres://crm_app:${TEST_APP_PASSWORD}@${host}:${port}/${TEST_DB_NAME}`;
