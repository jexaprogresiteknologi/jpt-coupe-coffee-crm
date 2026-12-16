/**
 * Minimal structured logger: one JSON line per event on stdout/stderr.
 *
 * Rule (CLAUDE.md): never pass phone numbers, emails, names, API keys or codes in `fields`.
 * Log member ids and job names instead.
 */
export type LogFields = Record<string, string | number | boolean | null | undefined>;

export type Logger = {
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
};

function emit(level: "info" | "warn" | "error", message: string, fields?: LogFields) {
  const line = JSON.stringify({ t: new Date().toISOString(), level, message, ...fields });
  (level === "info" ? console.info : level === "warn" ? console.warn : console.error)(line);
}

export const log: Logger = {
  info: (m, f) => emit("info", m, f),
  warn: (m, f) => emit("warn", m, f),
  error: (m, f) => emit("error", m, f),
};

/** Error text safe for logs: the message only, never the query or parameters a driver may attach. */
export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
