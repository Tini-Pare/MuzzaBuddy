import { afterEach, describe, expect, it, vi } from "vitest";
import { searchPlaces } from "./openMeteoPlaces";

afterEach(() => vi.unstubAllGlobals());

const place = (over: object) => ({
  id: 1,
  name: "Palermo",
  latitude: -34.58,
  longitude: -58.43,
  feature_code: "PPLX",
  admin1: "Ciudad Autónoma de Buenos Aires",
  admin2: "Comuna 14",
  ...over,
});

describe("searchPlaces", () => {
  it("busca por el nombre, sin lo que sigue a la coma, y arma la dirección", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(Response.json({ results: [place({}), place({ id: 2, admin1: "Provincia de Corrientes" })] }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await searchPlaces("Palermo, CABA");
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get("name")).toBe("Palermo");
    expect(result).toMatchObject({
      ok: true,
      places: [{ address: "Palermo, CABA", detail: "Comuna 14", lat: -34.58 }, { address: "Palermo, Corrientes" }],
    });
  });

  it.each(["caba", "C.A.B.A.", "Capital Federal"])("entiende %s como Buenos Aires", async (text) => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ results: [] }));
    vi.stubGlobal("fetch", fetchMock);
    await searchPlaces(text);
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get("name")).toBe("Buenos Aires");
  });

  it("descarta lo que no es un lugar poblado", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ results: [place({ feature_code: "AIRP" })] })));
    expect(await searchPlaces("La Plata")).toEqual({ ok: true, places: [] });
  });

  it("sin resultados devuelve una lista vacía, y si la API falla lo dice", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ generationtime_ms: 0.1 })));
    expect(await searchPlaces("Xyz")).toEqual({ ok: true, places: [] });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    expect(await searchPlaces("Xyz")).toMatchObject({ ok: false, reason: "http_error" });
  });
});
