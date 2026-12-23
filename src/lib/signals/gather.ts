import type { Shift } from "@/lib/domain/dates";
import { COLD_BELOW_C, type Condition, type Conditions } from "@/lib/domain/demand";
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
 *
 * `assumed` son las condiciones de un escenario ("¿y si llueve?"): el dato real que
 * reemplazan no se usa, así que tampoco se cita ni se avisa si falta.
 */
export async function gatherSignals(date: string, shift: Shift, assumed: Partial<Conditions> = {}): Promise<Signals> {
  const [weather, holiday, matches] = await Promise.all([
    forecastForShift(date, shift),
    holidayOn(date),
    matchesOn(date),
  ]);
  const warnings: string[] = [];
  const sources: string[] = [];

  const consulted: {
    result: ForecastResult | HolidayResult | MatchesResult;
    gives: Condition[];
    ifMissing: [string, string];
  }[] = [
    {
      result: weather,
      gives: ["rain", "cold"],
      ifMissing: ["No pude consultar el clima", "Predigo como si no lloviera ni hiciera frío."],
    },
    {
      result: holiday,
      gives: ["holiday"],
      ifMissing: ["No pude consultar los feriados", "Tomo el día como no feriado."],
    },
    {
      result: matches,
      gives: ["bigMatch"],
      ifMissing: ["No pude consultar los partidos", "Predigo como si no hubiera, pero puede haber alguno."],
    },
  ];
  for (const { result, gives, ifMissing } of consulted) {
    if (gives.every((c) => assumed[c] !== undefined)) continue;
    if (result.ok) sources.push(result.source);
    else warnings.push(`${ifMissing[0]}: ${result.reason}. ${ifMissing[1]}`);
  }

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
