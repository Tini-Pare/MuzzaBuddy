import { fetchHolidays } from "@/lib/clients/nagerDate";
import { fetchHourlyRange, OPEN_METEO_ARCHIVE_URL, OPEN_METEO_URL } from "@/lib/clients/openMeteo";
import { loadRestaurant } from "@/lib/data/restaurant";
import { daysBetween, type Shift } from "@/lib/domain/dates";
import type { RestaurantSettings } from "@/lib/domain/restaurant";
import { summarizeShiftWeather, type HourlyForecast, type ShiftWeather } from "@/lib/domain/weather";
import { describeFailure } from "@/lib/http";
import { DEMO_RESTAURANT } from "@/lib/restaurant";
import { matchesOn, type MatchesResult } from "./matches";

// Condiciones de muchos turnos ya pasados, para importar ventas. gatherSignals
// consulta turno por turno; con un año de historial serían cientos de pedidos.

/** El pronóstico guarda unos 90 días; con margen, lo anterior se pide al archivo. */
const RECENT_DAYS = 85;
/** footballdata.io da 1000 consultas por mes y cada fecha usa 2. */
export const MAX_MATCH_DATES = 7;

export type PastSignals = {
  weather: (date: string, shift: Shift) => ShiftWeather | null;
  holiday: (date: string) => string | null;
  /** null si no se consultó o falló. */
  bigMatch: (date: string, shift: Shift) => boolean | null;
  warnings: string[];
};

async function pastWeather(dates: string[], today: string, { lat, lon }: RestaurantSettings) {
  const isRecent = (d: string) => daysBetween(d, today) <= RECENT_DAYS;
  const groups = [
    { url: OPEN_METEO_ARCHIVE_URL, days: dates.filter((d) => !isRecent(d)) },
    { url: OPEN_METEO_URL, days: dates.filter(isRecent) },
  ].filter((g) => g.days.length > 0);
  const results = await Promise.all(
    groups.map((g) => fetchHourlyRange(g.url, lat, lon, g.days[0], g.days[g.days.length - 1])),
  );

  // La respuesta trae todas las horas del período juntas: se separan por día.
  const byDate = new Map<string, HourlyForecast>();
  const warnings: string[] = [];
  for (const result of results) {
    if (!result.ok) {
      warnings.push(`No pude consultar parte del clima: ${describeFailure(result)}.`);
      continue;
    }
    const { time, temperature_2m, precipitation } = result.data.hourly;
    time.forEach((t, i) => {
      const day = byDate.get(t.slice(0, 10)) ?? { time: [], temperature_2m: [], precipitation: [] };
      day.time.push(t);
      day.temperature_2m.push(temperature_2m[i]);
      day.precipitation.push(precipitation[i]);
      byDate.set(t.slice(0, 10), day);
    });
  }
  return { byDate, warnings };
}

async function pastHolidays(dates: string[]) {
  const years = [...new Set(dates.map((d) => Number(d.slice(0, 4))))];
  const results = await Promise.all(years.map((y) => fetchHolidays(y, DEMO_RESTAURANT.countryCode)));
  const names = new Map(
    results.flatMap((r) => (r.ok ? r.data.filter((h) => h.global).map((h) => [h.date, h.localName] as const) : [])),
  );
  const warnings = results.flatMap((r, i) =>
    r.ok ? [] : [`No pude consultar los feriados de ${years[i]}: ${describeFailure(r)}. Quedaron como días comunes.`],
  );
  return { names, warnings };
}

async function pastMatches(dates: string[]) {
  const byDate = new Map<string, MatchesResult>();
  if (dates.length > MAX_MATCH_DATES) {
    return {
      byDate,
      warnings: [`No consulté los partidos: solo lo hago si el archivo tiene hasta ${MAX_MATCH_DATES} fechas.`],
    };
  }
  const results = await Promise.all(dates.map(matchesOn));
  results.forEach((r) => byDate.set(r.date, r));
  const failed = results.find((r) => !r.ok);
  return { byDate, warnings: failed && !failed.ok ? [`No pude consultar los partidos: ${failed.reason}.`] : [] };
}

/** `dates` va sin repetir y en orden. Si una fuente falla, sigue con las demás y avisa. Lanza si falla la base. */
export async function gatherPastSignals(dates: string[], today: string): Promise<PastSignals> {
  const restaurant = await loadRestaurant();
  const [weather, holidays, matches] = await Promise.all([
    pastWeather(dates, today, restaurant),
    pastHolidays(dates),
    pastMatches(dates),
  ]);
  return {
    weather: (date, shift) => {
      const hourly = weather.byDate.get(date);
      return hourly ? summarizeShiftWeather(hourly, shift, restaurant.hours) : null;
    },
    holiday: (date) => holidays.names.get(date) ?? null,
    bigMatch: (date, shift) => {
      const result = matches.byDate.get(date);
      return result?.ok ? result.bigMatch[shift] : null;
    },
    warnings: [...weather.warnings, ...holidays.warnings, ...matches.warnings],
  };
}
