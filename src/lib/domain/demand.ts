import { isoDayOfWeek, type Shift } from "./dates";
import { specialDay } from "./specialDays";
import { RAIN_THRESHOLD_MM } from "./weather";

// Predicción de pizzas por sabor con promedios, sin modelos de ML:
//   1. Base: promedio de los últimos turnos "normales" (sin lluvia, frío,
//      feriado ni partido) del mismo día de la semana y turno.
//   2. Un factor por condición y por sabor: cuánto se vendió en los turnos
//      con esa condición comparado con la base de esos mismos turnos.
//   3. Predicción = base × factores de las condiciones que se dan ese día.
// Las fiestas (Navidad, Año Nuevo...) no entran en los promedios: ver specialDays.ts.
// Todo es código determinista: el modelo de lenguaje solo pide la predicción
// y la explica.

export const CONDITIONS = ["rain", "cold", "holiday", "bigMatch"] as const;
export type Condition = (typeof CONDITIONS)[number];
export type Conditions = Record<Condition, boolean>;

export const CONDITION_LABELS: Record<Condition, string> = {
  rain: "lluvia",
  cold: "frío",
  holiday: "feriado",
  bigMatch: "partido importante",
};

/** Debajo de esta temperatura promedio el turno cuenta como "frío". */
export const COLD_BELOW_C = 14;

export type HistoryRow = {
  date: string; // YYYY-MM-DD
  shift: Shift;
  conditions: Conditions;
  sales: Record<string, number>; // unidades vendidas por sabor
};

export type DemandOptions = {
  /** Cuántos turnos normales recientes promediar para la base. */
  window?: number;
  /** Mínimo de turnos para confiar en un factor. */
  minSamples?: number;
};

export type ProductForecast = {
  product: string;
  base: number;
  factors: Partial<Record<Condition, number>>;
  predicted: number;
};

export type DemandForecast = {
  date: string;
  shift: Shift;
  dayOfWeek: number;
  conditions: Conditions;
  products: ProductForecast[];
  totalPizzas: number;
  /** El turno más flojo y el más fuerte de los que forman el promedio, con los mismos ajustes que la predicción. */
  range: { low: number; high: number };
  baseSamples: number;
  factorSamples: Partial<Record<Condition, number>>;
  notes: string[];
};

const NO_CONDITIONS: Conditions = { rain: false, cold: false, holiday: false, bigMatch: false };
const isNormal = (c: Conditions) => CONDITIONS.every((k) => !c[k]);
const round2 = (x: number) => Math.round(x * 100) / 100;
const round1 = (x: number) => Math.round(x * 10) / 10;

function mean(rows: HistoryRow[], product: string) {
  return rows.length === 0 ? 0 : rows.reduce((a, r) => a + (r.sales[product] ?? 0), 0) / rows.length;
}

/** Primera fecha con ventas cargadas de cada sabor: antes de eso no estaba en la carta. */
function firstSales(history: HistoryRow[]): Record<string, string> {
  const first: Record<string, string> = {};
  for (const row of history) {
    for (const product of Object.keys(row.sales)) {
      if (!first[product] || row.date < first[product]) first[product] = row.date;
    }
  }
  return first;
}

function sameSlot(history: HistoryRow[], date: string, shift: Shift) {
  const dow = isoDayOfWeek(date);
  return history.filter((r) => r.shift === shift && r.date < date && isoDayOfWeek(r.date) === dow);
}

/** Turnos normales recientes del mismo día y turno, anteriores a `date`. */
function baseRows(history: HistoryRow[], date: string, shift: Shift, window: number) {
  return sameSlot(history, date, shift)
    .filter((r) => isNormal(r.conditions))
    .slice(-window);
}

export function productsIn(history: HistoryRow[]): string[] {
  return [...new Set(history.flatMap((r) => Object.keys(r.sales)))];
}

/**
 * Factor de una condición para cada sabor: ventas en los turnos que tuvieron
 * solo esa condición, divididas por la base que tenía cada uno de esos turnos.
 * Se usa cociente de sumas (no promedio de cocientes) para que un turno flojo
 * no pese de más.
 */
function conditionFactor(
  history: HistoryRow[],
  condition: Condition,
  shift: Shift,
  before: string,
  since: Record<string, string>,
  window: number,
  minSamples: number,
) {
  const products = Object.keys(since);
  const sold: Record<string, number> = {};
  const expected: Record<string, number> = {};
  const productSamples: Record<string, number> = {};
  let samples = 0;
  for (const row of history) {
    if (row.shift !== shift || row.date >= before) continue;
    const onlyThis = CONDITIONS.every((k) => row.conditions[k] === (k === condition));
    if (!onlyThis) continue;
    const base = baseRows(history, row.date, shift, window);
    if (base.length === 0) continue;
    samples++;
    for (const p of products) {
      const productBase = base.filter((r) => r.date >= since[p]);
      if (productBase.length === 0) continue; // el sabor todavía no existía
      sold[p] = (sold[p] ?? 0) + (row.sales[p] ?? 0);
      expected[p] = (expected[p] ?? 0) + mean(productBase, p);
      productSamples[p] = (productSamples[p] ?? 0) + 1;
    }
  }
  // Un sabor nuevo con pocos turnos en esa condición no se ajusta.
  const factors = Object.fromEntries(
    products.map((p) => [p, expected[p] && productSamples[p] >= minSamples ? sold[p] / expected[p] : 1]),
  );
  return { samples, factors };
}

export function predictDemand(
  allHistory: HistoryRow[],
  target: { date: string; shift: Shift; conditions: Conditions },
  { window = 8, minSamples = 3 }: DemandOptions = {},
): DemandForecast | null {
  const { date, shift, conditions } = target;
  // Una Navidad floja no dice nada de un viernes común ni de los demás feriados.
  const history = allHistory.filter((r) => !specialDay(r.date, r.shift));
  // Los sabores que ya se vendían antes de esa fecha.
  const since = Object.fromEntries(Object.entries(firstSales(history)).filter(([, first]) => first < date));
  const products = productsIn(history).filter((p) => since[p]);
  const notes: string[] = [];

  let base = baseRows(history, date, shift, window);
  if (base.length < minSamples) {
    base = sameSlot(history, date, shift).slice(-window);
    if (base.length > 0)
      notes.push(`Hay pocos turnos normales de ese día; la base usa ${base.length} turnos con cualquier condición.`);
  }
  if (base.length === 0) return null;

  const active = CONDITIONS.filter((c) => conditions[c]);
  const factorSamples: Partial<Record<Condition, number>> = {};
  const factorsByCondition: Partial<Record<Condition, Record<string, number>>> = {};
  for (const c of active) {
    const { samples, factors } = conditionFactor(history, c, shift, date, since, window, minSamples);
    factorSamples[c] = samples;
    if (samples < minSamples) {
      notes.push(
        `Solo hay ${samples} turno${samples === 1 ? "" : "s"} con ${CONDITION_LABELS[c]} en el historial; no ajusté por ${CONDITION_LABELS[c]}.`,
      );
      continue;
    }
    factorsByCondition[c] = factors;
  }

  // Cuánto se vendió de verdad en cada uno de esos turnos: el promedio solo esconde cuánto varían.
  const totals = base.map(() => 0);
  const forecasts = products.map((product) => {
    // Un sabor nuevo se promedia solo desde que está en la carta; contar los turnos
    // anteriores como cero lo haría parecer mucho menos vendido.
    const productBase = base.filter((r) => r.date >= since[product]);
    if (productBase.length === 0)
      notes.push(`${product} es nuevo y todavía no tiene ventas de ese día y turno: no lo pude estimar.`);
    else if (productBase.length < Math.min(minSamples, base.length)) {
      notes.push(
        `${product} es nuevo: su número sale de ${productBase.length} turno${productBase.length === 1 ? "" : "s"}.`,
      );
    }
    const b = mean(productBase, product);
    const factors: Partial<Record<Condition, number>> = {};
    let adjust = 1;
    for (const c of active) {
      const f = factorsByCondition[c]?.[product];
      if (f === undefined) continue;
      factors[c] = round2(f);
      adjust *= f;
    }
    // En los turnos de antes de que existiera el sabor se cuenta su promedio, no cero.
    base.forEach((r, i) => (totals[i] += (r.date >= since[product] ? (r.sales[product] ?? 0) : b) * adjust));
    return { product, base: round1(b), factors, predicted: Math.round(b * adjust) };
  });

  return {
    date,
    shift,
    dayOfWeek: isoDayOfWeek(date),
    conditions,
    products: forecasts,
    totalPizzas: forecasts.reduce((a, p) => a + p.predicted, 0),
    range: { low: Math.round(Math.min(...totals)), high: Math.round(Math.max(...totals)) },
    baseSamples: base.length,
    factorSamples,
    notes,
  };
}

/** Línea de comparación: promedio simple del mismo día y turno, sin mirar condiciones. */
export function simpleAverage(history: HistoryRow[], date: string, shift: Shift): Record<string, number> | null {
  const rows = sameSlot(history, date, shift);
  if (rows.length === 0) return null;
  return Object.fromEntries(productsIn(history).map((p) => [p, mean(rows, p)]));
}

export function conditionsFrom(input: {
  precipitationMm: number | null;
  temperatureC: number | null;
  isHoliday: boolean;
  isBigMatch: boolean;
}): Conditions {
  return {
    rain: (input.precipitationMm ?? 0) >= RAIN_THRESHOLD_MM,
    cold: input.temperatureC !== null && input.temperatureC < COLD_BELOW_C,
    holiday: input.isHoliday,
    bigMatch: input.isBigMatch,
  };
}

export { NO_CONDITIONS };
