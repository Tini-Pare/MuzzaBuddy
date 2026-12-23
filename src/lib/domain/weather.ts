import type { Shift, ShiftHours } from "./dates";

export type HourlyForecast = {
  time: string[]; // "YYYY-MM-DDTHH:mm" en hora local
  temperature_2m: (number | null)[];
  precipitation: (number | null)[];
};

export type ShiftWeather = {
  temperatureC: number;
  precipitationMm: number;
  rains: boolean;
  hoursUsed: number;
};

/** Desde 1 mm en el turno se considera que llueve (mismo umbral que el seed). */
export const RAIN_THRESHOLD_MM = 1;

const round1 = (x: number) => Math.round(x * 10) / 10;

/**
 * Resume el pronóstico por hora en lo que importa para el turno: temperatura
 * promedio y lluvia total en sus horas. Las horas sin dato se ignoran.
 * Devuelve null si no hay ninguna hora con dato.
 */
export function summarizeShiftWeather(hourly: HourlyForecast, shift: Shift, hours: ShiftHours): ShiftWeather | null {
  const [from, to] = hours[shift];
  const temps: number[] = [];
  let rain = 0;
  hourly.time.forEach((t, i) => {
    const hour = Number(t.slice(11, 13));
    if (hour < from || hour >= to) return;
    const temp = hourly.temperature_2m[i];
    const mm = hourly.precipitation[i];
    if (temp === null || temp === undefined) return;
    temps.push(temp);
    rain += mm ?? 0;
  });
  if (temps.length === 0) return null;
  const precipitationMm = round1(rain);
  return {
    temperatureC: round1(temps.reduce((a, b) => a + b, 0) / temps.length),
    precipitationMm,
    rains: precipitationMm >= RAIN_THRESHOLD_MM,
    hoursUsed: temps.length,
  };
}
