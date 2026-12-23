import { dayName, isoDayOfWeek, type Shift } from "./dates";
import { productsIn, type HistoryRow } from "./demand";

export type SalesFilters = {
  from?: string; // YYYY-MM-DD, inclusive
  to?: string; // YYYY-MM-DD, inclusive
  shift?: Shift;
  dayOfWeek?: number; // 1 = lunes ... 7 = domingo
};

export type SalesSummary = {
  /** Primer y último turno que entraron en la suma: puede ser menos que lo pedido. */
  period: { from: string; to: string };
  shift: Shift | "todos";
  dayName: string | "todos";
  shiftsCount: number;
  totalPizzas: number;
  averagePerShift: number;
  /** De más a menos vendida. */
  products: { product: string; units: number; sharePercent: number; averagePerShift: number }[];
};

export type SalesGroup = {
  /** "viernes", "julio" o, si el período abarca más de un año, "julio 2026". */
  label: string;
  units: number;
  /** Días con ventas cargadas. */
  days: number;
  averagePerDay: number;
  /** Solo en meses: faltan días, así que su total no es comparable con el de un mes entero. */
  incomplete: boolean;
};

export type GroupedSales = {
  groupBy: "dia" | "mes";
  /** En orden de calendario. */
  groups: SalesGroup[];
  /** El día con mejor promedio o el mes con mayor total. */
  best: SalesGroup;
  /** Nombres de más a menos vendido, para que el modelo no tenga que ordenar números. */
  ranking: string[];
};

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

const round1 = (n: number) => Math.round(n * 10) / 10;

function filterRows(history: HistoryRow[], { from, to, shift, dayOfWeek }: SalesFilters): HistoryRow[] {
  return history.filter(
    (r) =>
      (!from || r.date >= from) &&
      (!to || r.date <= to) &&
      (!shift || r.shift === shift) &&
      (!dayOfWeek || isoDayOfWeek(r.date) === dayOfWeek),
  );
}

/** Cuántos días tiene un mes ("YYYY-MM"), o cuántos de un día de la semana. */
function daysInMonth(month: string, dayOfWeek?: number): number {
  const [year, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const dates = Array.from({ length: last }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  return dayOfWeek ? dates.filter((d) => isoDayOfWeek(d) === dayOfWeek).length : last;
}

/** Ventas por día de la semana o por mes de los turnos que cumplen los filtros; null si no hay ninguno. */
export function groupSales(
  history: HistoryRow[],
  groupBy: "dia" | "mes",
  filters: SalesFilters = {},
): GroupedSales | null {
  const rows = filterRows(history, filters);
  if (rows.length === 0) return null;

  const byKey = new Map<string, { units: number; dates: Set<string> }>();
  for (const r of rows) {
    const key = groupBy === "dia" ? String(isoDayOfWeek(r.date)) : r.date.slice(0, 7);
    const group = byKey.get(key) ?? { units: 0, dates: new Set<string>() };
    group.units += Object.values(r.sales).reduce((sum, n) => sum + n, 0);
    group.dates.add(r.date);
    byKey.set(key, group);
  }
  const manyYears = new Set(rows.map((r) => r.date.slice(0, 4))).size > 1;
  const groups = [...byKey]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, { units, dates }]): SalesGroup => {
      const month = MONTHS[Number(key.slice(5, 7)) - 1];
      return {
        label: groupBy === "dia" ? dayName(Number(key)) : manyYears ? `${month} ${key.slice(0, 4)}` : month,
        units,
        days: dates.size,
        averagePerDay: round1(units / dates.size),
        incomplete: groupBy === "mes" && dates.size < daysInMonth(key, filters.dayOfWeek),
      };
    });
  // Los días se comparan por promedio: en un período puede haber más lunes que domingos.
  const value = (g: SalesGroup) => (groupBy === "dia" ? g.averagePerDay : g.units);
  const sorted = [...groups].sort((a, b) => value(b) - value(a));
  return { groupBy, groups, best: sorted[0], ranking: sorted.map((g) => g.label) };
}

/** Suma las ventas por sabor de los turnos que cumplen los filtros; null si no hay ninguno. */
export function summarizeSales(history: HistoryRow[], filters: SalesFilters = {}): SalesSummary | null {
  const { shift, dayOfWeek } = filters;
  const rows = filterRows(history, filters);
  if (rows.length === 0) return null;

  const units = productsIn(rows).map((product) => ({
    product,
    units: rows.reduce((sum, r) => sum + (r.sales[product] ?? 0), 0),
  }));
  const total = units.reduce((sum, p) => sum + p.units, 0);
  const dates = rows.map((r) => r.date).sort();
  return {
    period: { from: dates[0], to: dates[dates.length - 1] },
    shift: shift ?? "todos",
    dayName: dayOfWeek ? dayName(dayOfWeek) : "todos",
    shiftsCount: rows.length,
    totalPizzas: total,
    averagePerShift: round1(total / rows.length),
    products: units
      .sort((a, b) => b.units - a.units || a.product.localeCompare(b.product))
      .map((p) => ({
        ...p,
        sharePercent: total ? round1((p.units / total) * 100) : 0,
        averagePerShift: round1(p.units / rows.length),
      })),
  };
}
