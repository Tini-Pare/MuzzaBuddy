import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forecastForShift } from "./getForecast";

const loadRestaurant = vi.fn();
vi.mock("@/lib/data/restaurant", () => ({ loadRestaurant: () => loadRestaurant() }));

beforeEach(() => {
  loadRestaurant.mockReset().mockResolvedValue({
    address: "Palermo, CABA",
    lat: -34.5885,
    lon: -58.4306,
    hours: { mediodia: [11, 16], noche: [19, 24] },
  });
});
afterEach(() => vi.unstubAllGlobals());

const hourly = {
  time: Array.from({ length: 24 }, (_, h) => `2026-12-25T${String(h).padStart(2, "0")}:00`),
  temperature_2m: Array.from({ length: 24 }, () => 22),
  precipitation: Array.from({ length: 24 }, (_, h) => (h === 20 ? 4 : 0)),
};

describe("forecastForShift", () => {
  it("devuelve el clima del turno con la fuente", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ hourly })));
    expect(await forecastForShift("2026-12-25", "noche", "2026-12-21")).toMatchObject({
      ok: true,
      temperatureC: 22,
      precipitationMm: 4,
      rains: true,
      source: "https://api.open-meteo.com/v1/forecast",
    });
  });

  it("los dos turnos de un día comparten un solo pedido a la API", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ hourly }));
    vi.stubGlobal("fetch", fetchMock);
    const results = await Promise.all([
      forecastForShift("2026-12-25", "mediodia", "2026-12-21"),
      forecastForShift("2026-12-25", "noche", "2026-12-21"),
    ]);
    expect(results).toMatchObject([
      { ok: true, precipitationMm: 0 },
      { ok: true, precipitationMm: 4 },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("usa la ubicación y el horario que configuró el local", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ hourly }));
    vi.stubGlobal("fetch", fetchMock);
    loadRestaurant.mockResolvedValue({
      address: "Rosario, Santa Fe",
      lat: -32.95,
      lon: -60.64,
      hours: { mediodia: [11, 16], noche: [21, 24] },
    });
    // La lluvia de las 20 queda afuera de un turno que arranca a las 21.
    expect(await forecastForShift("2026-12-25", "noche", "2026-12-21")).toMatchObject({
      ok: true,
      precipitationMm: 0,
      rains: false,
    });
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect([url.searchParams.get("latitude"), url.searchParams.get("longitude")]).toEqual(["-32.95", "-60.64"]);
  });

  it("si no puede leer la ubicación no usa otra ubicación: devuelve ok: false", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    loadRestaurant.mockRejectedValue(new Error("connection refused"));
    expect(await forecastForShift("2026-12-25", "noche", "2026-12-21")).toMatchObject({
      ok: false,
      reason: "no pude leer la ubicación del local",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rechaza una fecha a más de 16 días sin llamar a la API", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const result = await forecastForShift("2027-01-20", "noche", "2026-12-21");
    expect(result).toMatchObject({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("si la API falla devuelve ok: false con el motivo, sin lanzar", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    expect(await forecastForShift("2026-12-25", "noche", "2026-12-21")).toEqual({
      ok: false,
      reason: "la API respondió con un error 503",
      source: "https://api.open-meteo.com/v1/forecast",
    });
  });
});
