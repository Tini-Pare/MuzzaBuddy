import { describe, expect, it } from "vitest";
import { summarizeShiftWeather } from "./weather";

const hours = Array.from({ length: 24 }, (_, h) => `2026-12-25T${String(h).padStart(2, "0")}:00`);

describe("summarizeShiftWeather", () => {
  it("promedia la temperatura y suma la lluvia solo en las horas del turno", () => {
    const temperature_2m = hours.map((_, h) => (h >= 19 ? 20 : 30));
    const precipitation = hours.map((_, h) => (h === 21 ? 2.5 : h === 3 ? 10 : 0));
    expect(summarizeShiftWeather({ time: hours, temperature_2m, precipitation }, "noche")).toEqual({
      temperatureC: 20,
      precipitationMm: 2.5,
      rains: true,
      hoursUsed: 5,
    });
  });

  it("ignora horas sin dato y no marca lluvia por debajo de 1 mm", () => {
    const temperature_2m = hours.map((_, h) => (h === 12 ? null : 25));
    const precipitation = hours.map(() => 0.1);
    expect(summarizeShiftWeather({ time: hours, temperature_2m, precipitation }, "mediodia")).toMatchObject({
      hoursUsed: 4,
      rains: false,
    });
  });

  it("devuelve null si no hay datos para el turno", () => {
    expect(summarizeShiftWeather({ time: [], temperature_2m: [], precipitation: [] }, "noche")).toBeNull();
  });
});
