/**
 * HTTP client for Runchise (docs/crm/03-runchise-integration.md, "Client rules").
 *
 * Never logs the API key, query strings (they carry phone numbers), request bodies or response bodies.
 * Errors carry the method, path and status only.
 */
import type { z } from "zod";
import { errorText, type Logger } from "../log";
import { sleep as realSleep, type Limiter } from "./limiter";

export const DEFAULT_BASE_URL = "https://api.runchise.com/api/public";
const TIMEOUT_MS = 10_000;
const RATE_LIMIT_WAITS = [1, 2, 4, 8, 16, 32, 60];
const SERVER_RETRIES = 3;

export class RunchiseError extends Error {
  constructor(
    readonly kind: "http" | "network" | "schema",
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "RunchiseError";
  }
}

export type ClientOptions = {
  apiKey: string;
  baseUrl?: string;
  limiter: Limiter;
  log?: Logger;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
};

export type RequestOptions = {
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
};

export type Client = ReturnType<typeof createClient>;

export function createClient(options: ClientOptions) {
  const { apiKey, limiter, log, fetch: send = fetch, sleep = realSleep } = options;
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");

  /** The parsed JSON body, or undefined for an empty one. */
  async function raw(method: "GET" | "POST" | "PATCH", path: string, request: RequestOptions = {}): Promise<unknown> {
    const url = new URL(baseUrl + path);
    for (const [key, value] of Object.entries(request.query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    // A repeated POST could create a second customer or code, so only reads and updates are retried
    // after a failure whose outcome is unknown. A 429 was refused outright and is safe to repeat.
    const repeatable = method !== "POST";
    let rateLimited = 0;
    let failed = 0;

    for (;;) {
      await limiter.acquire();
      const started = Date.now();
      let response: Response;
      let text: string;
      try {
        response = await send(url, {
          method,
          headers: {
            // Sent as configured: if the live API wants "Bearer <key>", put that in the variable.
            Authorization: apiKey,
            Accept: "application/json",
            "Content-Type": "application/json",
            "X-Locale": "en",
          },
          body: request.body === undefined ? undefined : JSON.stringify(request.body),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        text = await response.text();
      } catch (err) {
        log?.warn("runchise request failed", { method, path, error: errorText(err).replaceAll(apiKey, "***") });
        if (repeatable && failed < SERVER_RETRIES) {
          await sleep(1000 * 2 ** failed++);
          continue;
        }
        throw new RunchiseError("network", `Runchise ${method} ${path} could not be reached`);
      }
      log?.info("runchise request", { method, path, status: response.status, ms: Date.now() - started });

      if (response.status === 429 && rateLimited < RATE_LIMIT_WAITS.length) {
        await sleep(1000 * RATE_LIMIT_WAITS[rateLimited++]);
        continue;
      }
      if (response.status >= 500 && repeatable && failed < SERVER_RETRIES) {
        await sleep(1000 * 2 ** failed++);
        continue;
      }
      if (!response.ok) {
        throw new RunchiseError("http", `Runchise ${method} ${path} answered ${response.status}`, response.status);
      }
      if (!text) return undefined;
      try {
        return JSON.parse(text) as unknown;
      } catch {
        throw new RunchiseError("schema", `Runchise ${method} ${path} did not answer with JSON`, response.status);
      }
    }
  }

  /** Like `raw`, but an answer in an unexpected shape is an error, not a guess. */
  async function request<T extends z.ZodType>(
    method: "GET" | "POST" | "PATCH",
    path: string,
    schema: T,
    options?: RequestOptions,
  ): Promise<z.infer<T>> {
    const parsed = schema.safeParse(await raw(method, path, options));
    if (!parsed.success) {
      const where = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")} ${i.code}`);
      throw new RunchiseError("schema", `Runchise ${method} ${path}: unexpected response (${where.join("; ")})`);
    }
    return parsed.data;
  }

  return { raw, request };
}
