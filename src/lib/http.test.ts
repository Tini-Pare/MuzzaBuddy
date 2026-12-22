import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { fetchJson } from "@/lib/http";

const Schema = z.object({ value: z.number() });

afterEach(() => vi.unstubAllGlobals());

describe("fetchJson", () => {
  it("devuelve los datos cuando la respuesta cumple el schema", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ value: 3 })));
    expect(await fetchJson("https://x.test", Schema)).toEqual({ ok: true, data: { value: 3 } });
  });

  it("corta ante un 429 sin reintentar", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await fetchJson("https://x.test", Schema);
    expect(result).toEqual({ ok: false, reason: "rate_limited", status: 429 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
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
