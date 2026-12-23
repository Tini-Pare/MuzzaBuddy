import { describe, expect, it } from "vitest";
import { summarizeShiftWeather } from "./weather";

const time = Array.from({ length: 24 }, (_, h) => `2026-12-25T${String(h).padStart(2, "0")}:00`);
const HOURS = { mediodia: [11, 16], noche: [19, 24] } as const;

describe("summarizeShiftWeather", () => {
  it("promedia la temperatura y suma la lluvia solo en las horas del turno", () => {
    const temperature_2m = time.map((_, h) => (h >= 19 ? 20 : 30));
    const precipitation = time.map((_, h) => (h === 21 ? 2.5 : h === 3 ? 10 : 0));
    expect(summarizeShiftWeather({ time, temperature_2m, precipitation }, "noche", HOURS)).toEqual({
      temperatureC: 20,
      precipitationMm: 2.5,
      rains: true,
      hoursUsed: 5,
    });
  });

  it("usa el horario que configuró el local", () => {
    const temperature_2m = time.map((_, h) => h);
    const precipitation = time.map((_, h) => (h === 18 ? 3 : 0));
    expect(
      summarizeShiftWeather({ time, temperature_2m, precipitation }, "noche", { mediodia: [11, 15], noche: [18, 21] }),
    ).toEqual({
      temperatureC: 19,
      precipitationMm: 3,
      rains: true,
      hoursUsed: 3,
    });
  });

  it("ignora horas sin dato y no marca lluvia por debajo de 1 mm", () => {
    const temperature_2m = time.map((_, h) => (h === 12 ? null : 25));
    const precipitation = time.map(() => 0.1);
    expect(summarizeShiftWeather({ time, temperature_2m, precipitation }, "mediodia", HOURS)).toMatchObject({
      hoursUsed: 4,
      rains: false,
    });
  });

  it("devuelve null si no hay datos para el turno", () => {
    expect(summarizeShiftWeather({ time: [], temperature_2m: [], precipitation: [] }, "noche", HOURS)).toBeNull();
  });
});
