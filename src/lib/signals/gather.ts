import type { Shift } from "@/lib/domain/dates";
import { COLD_BELOW_C, type Conditions } from "@/lib/domain/demand";
import { forecastForShift, type ForecastResult } from "@/lib/tools/getForecast";
import { holidayOn, type HolidayResult } from "./holidays";
import { matchesOn, type MatchesResult } from "./matches";

export type Signals = {
  conditions: Conditions;
  weather: ForecastResult;
  holiday: HolidayResult;
  matches: MatchesResult;
  sources: string[];
  warnings: string[];
};

/**
 * Junta clima, feriado y partidos de un turno en paralelo. Si una fuente falla,
 * esa condición queda en false y se agrega un aviso: la predicción sigue con
 * lo que hay en vez de cortarse.
 */
export async function gatherSignals(date: string, shift: Shift): Promise<Signals> {
  const [weather, holiday, matches] = await Promise.all([forecastForShift(date, shift), holidayOn(date), matchesOn(date)]);
  const warnings: string[] = [];
  const sources: string[] = [];

  if (weather.ok) sources.push(weather.source);
  else warnings.push(`Sin clima: ${weather.reason}. Predigo como si no lloviera ni hiciera frío.`);
  if (holiday.ok) sources.push(holiday.source);
  else warnings.push(`Sin feriados: ${holiday.reason}. Tomo el día como no feriado.`);
  if (matches.ok) {
    sources.push(...matches.sources);
    warnings.push(...matches.warnings);
  } else warnings.push(`Sin partidos: ${matches.reason}. Predigo como si no hubiera partido.`);

  return {
    conditions: {
      rain: weather.ok && weather.rains,
      cold: weather.ok && weather.temperatureC < COLD_BELOW_C,
      holiday: holiday.ok && holiday.isHoliday,
      bigMatch: matches.ok && matches.bigMatch[shift],
    },
    weather,
    holiday,
    matches,
    sources,
    warnings,
  };
}
