import { loadHistory } from "@/lib/data/history";
import { loadProducts } from "@/lib/data/sales";
import {
  dayName,
  daysBetween,
  isoDayOfWeek,
  pluralDay,
  SHIFT_NAMES,
  SHIFTS,
  todayInBuenosAires,
  type Shift,
} from "@/lib/domain/dates";
import { CONDITIONS, predictDemand, type Condition, type DemandForecast, type HistoryRow } from "@/lib/domain/demand";
import { sumPizzas } from "@/lib/domain/shopping";
import { specialDay } from "@/lib/domain/specialDays";
import { gatherSignals, type Signals } from "@/lib/signals/gather";
import { MAX_FORECAST_DAYS } from "@/lib/tools/getForecast";

/**
 * Para una fecha sin pronóstico del tiempo todavía, el número es solo el promedio de los últimos turnos
 * de ese día. Se muestra entre qué valores se movieron, para que no parezca más exacto de lo que es.
 */
export type FarAverage = { low: number; high: number };

export type Scenario = Partial<Record<Condition, boolean>>;

export type ForecastOutcome =
  | ({
      ok: true;
      dayName: string;
      /** "Navidad" si el turno cae en una fiesta: el número es el de un día común y hay que confirmar si abren. */
      specialDay: string | null;
      signals: Pick<Signals, "weather" | "holiday" | "matches">;
      scenario: Scenario;
      /** Solo si la fecha está a más de MAX_FORECAST_DAYS días. */
      farAverage?: FarAverage;
      sources: string[];
      warnings: string[];
    } & Omit<DemandForecast, "range">)
  | { ok: false; reason: string };

/** Los dos turnos de un día y su suma. Si un turno no se pudo predecir, no está en `shifts` y se avisa. */
export type DayForecastOutcome =
  | {
      ok: true;
      date: string;
      dayName: string;
      totalPizzas: number;
      products: { product: string; predicted: number }[];
      shifts: Extract<ForecastOutcome, { ok: true }>[];
      farAverage?: FarAverage;
      sources: string[];
      warnings: string[];
    }
  | { ok: false; reason: string };

/**
 * El historial para predecir esa fecha. Desde hoy cuentan solo los productos de la carta: uno que
 * salió no se prepara ni se compra. Un turno pasado se compara con todo lo que se vendía.
 */
async function historyFor(date: string): Promise<HistoryRow[]> {
  if (date < todayInBuenosAires()) return loadHistory();
  const [history, products] = await Promise.all([loadHistory(), loadProducts()]);
  const onMenu = new Set(products.map((p) => p.name));
  return history.map((row) => ({
    ...row,
    sales: Object.fromEntries(Object.entries(row.sales).filter(([name]) => onMenu.has(name))),
  }));
}

/** Qué significa el número en una fiesta. No se inventa un ajuste: se dice qué hay en el historial. */
function specialDayNote(name: string, history: HistoryRow[], date: string, shift: Shift): string {
  const before = history.findLast((r) => r.date < date && r.date.slice(5) === date.slice(5) && r.shift === shift);
  const reference = `el número es el de un ${dayName(isoDayOfWeek(date))} común, sin el efecto de la fiesta, y vale solo si abren`;
  if (!before) return `Es ${name} y el historial no tiene ventas de esa fiesta: ${reference}.`;
  const sold = Object.values(before.sales).reduce((a, units) => a + units, 0);
  const year = before.date.slice(0, 4);
  return `Es ${name}: ${reference}. En ${year}, en el turno ${SHIFT_NAMES[shift]}, vendieron ${sold} pizzas.`;
}

/**
 * Predicción completa de un turno: junta las señales, aplica el escenario que
 * pidió el usuario ("¿y si llueve?") y calcula con el historial.
 * La usan predictDemand y buildShoppingList.
 */
export async function forecastShift(date: string, shift: Shift, scenario: Scenario = {}): Promise<ForecastOutcome> {
  const [history, signals] = await Promise.all([
    historyFor(date).catch(() => null),
    gatherSignals(date, shift, scenario),
  ]);
  if (!history) return { ok: false, reason: "no pude leer el historial de ventas de la base" };

  // En una fiesta no vale el ajuste de un feriado común, salvo que lo pidan como escenario.
  const special = specialDay(date, shift);
  const conditions = { ...signals.conditions, ...(special && { holiday: false }) };
  for (const c of CONDITIONS) {
    if (scenario[c] !== undefined) conditions[c] = scenario[c];
  }

  const forecast = predictDemand(history, { date, shift, conditions });
  if (!forecast)
    return { ok: false, reason: `no hay ventas registradas de un ${dayName(isoDayOfWeek(date))} ${shift}` };

  const { weather, holiday, matches, sources } = signals;
  const { range, ...prediction } = forecast;
  const name = dayName(forecast.dayOfWeek);
  const far = daysBetween(todayInBuenosAires(), date) > MAX_FORECAST_DAYS;
  const warnings = [
    ...(special ? [specialDayNote(special, history, date, shift)] : []),
    ...(far ? [`Falta mucho para esa fecha: el número es el promedio de los últimos ${pluralDay(name)}.`] : []),
    ...signals.warnings,
  ];
  return {
    ok: true,
    ...prediction,
    dayName: name,
    specialDay: special,
    signals: { weather, holiday, matches },
    scenario,
    ...(far && { farAverage: range }),
    sources: [...sources, "historial de ventas del local"],
    warnings,
  };
}

/**
 * Predicción del día cuando el usuario no aclara el turno: cada turno por
 * separado y el total. No se promedia, porque mediodía y noche venden muy
 * distinto y la media no sirve para preparar ninguno de los dos.
 */
export async function forecastDay(date: string, scenario: Scenario = {}): Promise<DayForecastOutcome> {
  const results = await Promise.all(
    SHIFTS.map(async (shift) => ({ shift, outcome: await forecastShift(date, shift, scenario) })),
  );
  const shifts = results.flatMap(({ outcome }) => (outcome.ok ? [outcome] : []));
  const failed = results.flatMap(({ shift, outcome }) => (outcome.ok ? [] : [{ shift, reason: outcome.reason }]));
  if (shifts.length === 0) return { ok: false, reason: [...new Set(failed.map((f) => f.reason))].join("; ") };
  const ranges = shifts.flatMap((s) => s.farAverage ?? []);

  return {
    ok: true,
    date,
    dayName: dayName(isoDayOfWeek(date)),
    totalPizzas: shifts.reduce((a, s) => a + s.totalPizzas, 0),
    products: Object.entries(sumPizzas(shifts)).map(([product, predicted]) => ({ product, predicted })),
    shifts,
    ...(ranges.length > 0 && {
      farAverage: { low: ranges.reduce((a, r) => a + r.low, 0), high: ranges.reduce((a, r) => a + r.high, 0) },
    }),
    sources: [...new Set(shifts.flatMap((s) => s.sources))],
    warnings: [
      ...new Set(shifts.flatMap((s) => s.warnings)),
      ...failed.map((f) => `El total no incluye el turno ${SHIFT_NAMES[f.shift]}: ${f.reason}.`),
    ],
  };
}
