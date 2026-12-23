import { tool } from "ai";
import { z } from "zod";
import { fetchHourlyForecast, OPEN_METEO_URL } from "@/lib/clients/openMeteo";
import { loadRestaurant } from "@/lib/data/restaurant";
import { daysBetween, todayInBuenosAires, type Shift } from "@/lib/domain/dates";
import type { RestaurantSettings } from "@/lib/domain/restaurant";
import { summarizeShiftWeather } from "@/lib/domain/weather";
import { describeFailure } from "@/lib/http";
import { dateInput } from "./dateInput";

/** Open-Meteo pronostica hasta 16 días y guarda los últimos ~90. */
export const MAX_FORECAST_DAYS = 16;
export const MAX_PAST_DAYS = 90;

export type ForecastResult =
  | {
      ok: true;
      date: string;
      shift: Shift;
      temperatureC: number;
      precipitationMm: number;
      rains: boolean;
      source: string;
    }
  | { ok: false; reason: string; source: string };

/** Lógica de la tool, separada para usarla desde otras tools y tests. */
export async function forecastForShift(
  date: string,
  shift: Shift,
  today = todayInBuenosAires(),
): Promise<ForecastResult> {
  const ahead = daysBetween(today, date);
  if (ahead > MAX_FORECAST_DAYS) {
    return {
      ok: false,
      reason: `la fecha está a ${ahead} días y el pronóstico llega hasta ${MAX_FORECAST_DAYS}`,
      source: OPEN_METEO_URL,
    };
  }
  if (ahead < -MAX_PAST_DAYS) {
    return { ok: false, reason: `no hay datos de clima de hace más de ${MAX_PAST_DAYS} días`, source: OPEN_METEO_URL };
  }

  let restaurant: RestaurantSettings;
  try {
    restaurant = await loadRestaurant();
  } catch {
    return { ok: false, reason: "no pude leer la ubicación del local", source: OPEN_METEO_URL };
  }

  const result = await fetchHourlyForecast(restaurant.lat, restaurant.lon, date);
  if (!result.ok) return { ok: false, reason: describeFailure(result), source: OPEN_METEO_URL };

  const weather = summarizeShiftWeather(result.data.hourly, shift, restaurant.hours);
  if (!weather)
    return { ok: false, reason: "Open-Meteo no trajo datos para las horas del turno", source: OPEN_METEO_URL };

  return {
    ok: true,
    date,
    shift,
    temperatureC: weather.temperatureC,
    precipitationMm: weather.precipitationMm,
    rains: weather.rains,
    source: OPEN_METEO_URL,
  };
}

export const getForecast = tool({
  description:
    "Pronóstico del clima en las horas de un turno del local: temperatura promedio, lluvia total en mm y si llueve (1 mm o más). " +
    "Usala antes de predecir la demanda de un día concreto, porque la lluvia cambia cuántas pizzas se venden. " +
    "No sirve para fechas a más de 16 días: en ese caso seguí sin clima y avisá.",
  inputSchema: z.object({
    date: dateInput("Fecha del turno"),
    shift: z.enum(["mediodia", "noche"]).describe("Turno: mediodia o noche"),
  }),
  execute: async ({ date, shift }) => forecastForShift(date, shift),
});
