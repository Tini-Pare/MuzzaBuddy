import { z } from "zod";

export type FetchFailure = {
  ok: false;
  reason: "timeout" | "rate_limited" | "http_error" | "invalid_response" | "network";
  status?: number;
  /** Segundos que la API pidió esperar (header Retry-After), si lo mandó. */
  retryAfterSeconds?: number;
};

export type FetchResult<T> = { ok: true; data: T } | FetchFailure;

/** Si la API pide esperar hasta esto, esperamos y reintentamos una vez; si pide más, cortamos. */
export const MAX_RETRY_AFTER_SECONDS = 2;

/** Lee Retry-After, que puede venir en segundos ("3") o como fecha HTTP. */
export function parseRetryAfter(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds);
  const date = Date.parse(value);
  if (Number.isNaN(date)) return undefined;
  return Math.max(0, Math.ceil((date - now) / 1000));
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * fetch con las reglas que comparten todas las APIs externas:
 *   - timeout de 8 s (AbortSignal.timeout)
 *   - un reintento ante 5xx o error de red
 *   - 429: si Retry-After es corto, espera y reintenta una vez; si no, corta
 *   - la respuesta se valida con Zod
 * Nunca lanza: devuelve un resultado tipado para que la tool explique qué pasó.
 */
export async function fetchJson<T>(
  url: string,
  schema: z.ZodType<T>,
  init: RequestInit = {},
  { timeoutMs = 8000, retries = 1, wait = sleep } = {},
): Promise<FetchResult<T>> {
  let waitedForRateLimit = false;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });

      if (res.status === 429) {
        const retryAfterSeconds = parseRetryAfter(res.headers.get("retry-after"));
        const canWait = retryAfterSeconds !== undefined && retryAfterSeconds <= MAX_RETRY_AFTER_SECONDS;
        if (canWait && !waitedForRateLimit) {
          waitedForRateLimit = true;
          await wait(retryAfterSeconds * 1000);
          attempt--; // esperar por el 429 no gasta el reintento de 5xx
          continue;
        }
        return { ok: false, reason: "rate_limited", status: 429, retryAfterSeconds };
      }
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

/** Texto corto para el modelo y el usuario según el motivo de la falla. */
export function describeFailure(f: FetchFailure): string {
  switch (f.reason) {
    case "timeout":
      return "la API no respondió a tiempo";
    case "rate_limited":
      return f.retryAfterSeconds
        ? `la API pidió esperar ${f.retryAfterSeconds} s (límite de uso)`
        : "se alcanzó el límite de uso de la API";
    case "invalid_response":
      return "la API respondió con datos que no tienen el formato esperado";
    case "http_error":
      return `la API respondió con un error ${f.status ?? ""}`.trim();
    default:
      return "no hubo conexión con la API";
  }
}
