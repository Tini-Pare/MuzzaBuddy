import { z } from "zod";

export type FetchResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: "timeout" | "rate_limited" | "http_error" | "invalid_response" | "network"; status?: number };

export async function fetchJson<T>(
  url: string,
  schema: z.ZodType<T>,
  init: RequestInit = {},
  { timeoutMs = 8000, retries = 1 } = {},
): Promise<FetchResult<T>> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });

      if (res.status === 429) return { ok: false, reason: "rate_limited", status: 429 };
      if (res.status >= 500 && attempt < retries) continue; // reintento ante 5xx
      if (!res.ok) return { ok: false, reason: "http_error", status: res.status };

      const parsed = schema.safeParse(await res.json());
      if (!parsed.success) return { ok: false, reason: "invalid_response", status: res.status };
      return { ok: true, data: parsed.data };
    } catch (err) {
      if (err instanceof DOMException && err.name === "TimeoutError") {
        return { ok: false, reason: "timeout" };
      }
      if (attempt < retries) continue; // reintento ante error de red
      return { ok: false, reason: "network" };
    }
  }
  return { ok: false, reason: "network" };
}
