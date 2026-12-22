import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { describeFailure, fetchJson, parseRetryAfter } from "@/lib/http";

const Schema = z.object({ value: z.number() });

afterEach(() => vi.unstubAllGlobals());

describe("fetchJson", () => {
  it("devuelve los datos cuando la respuesta cumple el schema", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ value: 3 })));
    expect(await fetchJson("https://x.test", Schema)).toEqual({ ok: true, data: { value: 3 } });
  });

  it("corta ante un 429 sin Retry-After, sin reintentar", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await fetchJson("https://x.test", Schema);
    expect(result).toEqual({ ok: false, reason: "rate_limited", status: 429, retryAfterSeconds: undefined });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("ante un 429 con Retry-After corto espera y reintenta una vez", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "1" } }))
      .mockResolvedValueOnce(Response.json({ value: 2 }));
    vi.stubGlobal("fetch", fetchMock);
    const wait = vi.fn().mockResolvedValue(undefined);
    expect(await fetchJson("https://x.test", Schema, {}, { wait })).toEqual({ ok: true, data: { value: 2 } });
    expect(wait).toHaveBeenCalledWith(1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("ante un 429 con Retry-After largo corta y devuelve cuánto esperar", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 429, headers: { "Retry-After": "60" } }));
    vi.stubGlobal("fetch", fetchMock);
    const wait = vi.fn();
    expect(await fetchJson("https://x.test", Schema, {}, { wait })).toEqual({
      ok: false,
      reason: "rate_limited",
      status: 429,
      retryAfterSeconds: 60,
    });
    expect(wait).not.toHaveBeenCalled();
  });

  it("reintenta una vez ante un 5xx", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ value: 1 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchJson("https://x.test", Schema)).toEqual({ ok: true, data: { value: 1 } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rechaza una respuesta que no cumple el schema", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ value: "tres" })));
    const result = await fetchJson("https://x.test", Schema);
    expect(result).toMatchObject({ ok: false, reason: "invalid_response" });
  });

  it("devuelve timeout si la API no contesta a tiempo", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new DOMException("The operation timed out.", "TimeoutError")),
    );
    expect(await fetchJson("https://x.test", Schema)).toEqual({ ok: false, reason: "timeout" });
  });
});

describe("parseRetryAfter", () => {
  it("lee segundos y fechas HTTP", () => {
    expect(parseRetryAfter("3")).toBe(3);
    expect(parseRetryAfter("Wed, 21 Oct 2026 07:28:05 GMT", Date.parse("Wed, 21 Oct 2026 07:28:00 GMT"))).toBe(5);
    expect(parseRetryAfter(null)).toBeUndefined();
    expect(parseRetryAfter("mañana")).toBeUndefined();
  });
});

describe("describeFailure", () => {
  it("explica cada motivo en castellano", () => {
    expect(describeFailure({ ok: false, reason: "timeout" })).toBe("la API no respondió a tiempo");
    expect(describeFailure({ ok: false, reason: "rate_limited", retryAfterSeconds: 30 })).toMatch(/30 s/);
  });
});
