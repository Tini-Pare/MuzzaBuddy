import { afterEach, describe, expect, it, vi } from "vitest";
import { forecastForShift } from "./getForecast";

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
