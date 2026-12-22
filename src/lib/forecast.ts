import { loadHistory } from "@/lib/data/history";
import { dayName, isoDayOfWeek, type Shift } from "@/lib/domain/dates";
import { CONDITIONS, predictDemand, type Condition, type DemandForecast } from "@/lib/domain/demand";
import { gatherSignals, type Signals } from "@/lib/signals/gather";

export type Scenario = Partial<Record<Condition, boolean>>;

export type ForecastOutcome =
  | ({ ok: true; dayName: string; signals: Pick<Signals, "weather" | "holiday" | "matches">; scenario: Scenario; sources: string[]; warnings: string[] } & DemandForecast)
  | { ok: false; reason: string };

/**
 * Predicción completa de un turno: junta las señales, aplica el escenario que
 * pidió el usuario ("¿y si llueve?") y calcula con el historial.
 * La usan predictDemand y buildShoppingList.
 */
export async function forecastShift(date: string, shift: Shift, scenario: Scenario = {}): Promise<ForecastOutcome> {
  let history;
  try {
    history = await loadHistory();
  } catch {
    return { ok: false, reason: "no pude leer el historial de ventas de la base" };
  }

  const signals = await gatherSignals(date, shift);
  const conditions = { ...signals.conditions };
  for (const c of CONDITIONS) {
    if (scenario[c] !== undefined) conditions[c] = scenario[c];
  }

  const forecast = predictDemand(history, { date, shift, conditions });
  if (!forecast) return { ok: false, reason: `no hay ventas registradas de un ${dayName(isoDayOfWeek(date))} ${shift}` };

  const { weather, holiday, matches, sources, warnings } = signals;
  return {
    ok: true,
    ...forecast,
    dayName: dayName(forecast.dayOfWeek),
    signals: { weather, holiday, matches },
    scenario,
    sources: [...sources, "historial de ventas del local (Supabase)"],
    warnings,
  };
}
