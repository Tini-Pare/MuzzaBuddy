import { describe, expect, it, vi } from "vitest";
import { gatherSignals } from "./gather";

const down = (source: string) => async () => ({ ok: false, reason: "no respondió", source });
vi.mock("@/lib/tools/getForecast", () => ({
  forecastForShift: async () => ({ ok: true, rains: false, temperatureC: 22, precipitationMm: 0, source: "clima" }),
}));
vi.mock("./holidays", () => ({ holidayOn: () => down("feriados")() }));
vi.mock("./matches", () => ({ matchesOn: () => down("partidos")() }));

describe("gatherSignals", () => {
  it("avisa las fuentes que fallan y cita las que usó", async () => {
    const { warnings, sources } = await gatherSignals("2026-06-05", "noche");
    expect(sources).toEqual(["clima"]);
    expect(warnings.map((w) => w.split(":")[0])).toEqual([
      "No pude consultar los feriados",
      "No pude consultar los partidos",
    ]);
  });

  it("en un escenario no cita ni avisa el dato que se reemplazó", async () => {
    const { warnings, sources } = await gatherSignals("2026-06-05", "noche", {
      rain: true,
      cold: false,
      bigMatch: true,
    });
    expect(sources).toEqual([]);
    expect(warnings.map((w) => w.split(":")[0])).toEqual(["No pude consultar los feriados"]);
  });
});
