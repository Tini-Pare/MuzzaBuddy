import { PIZZAS_PER_ORDER } from "@/lib/closing";
import { clearHistoryCache } from "@/lib/data/history";
import { loadIngredients } from "@/lib/data/inventory";
import { loadRestaurant } from "@/lib/data/restaurant";
import {
  loadLastSales,
  loadAllProducts,
  loadStoredShifts,
  saveShifts,
  type LastSales,
  type ShiftRecord,
} from "@/lib/data/sales";
import { notStarted, SHIFTS, todayInBuenosAires, type Shift } from "@/lib/domain/dates";
import type { CsvError } from "@/lib/domain/csv";
import { parseSalesCsv } from "@/lib/domain/salesCsv";
import { gatherPastSignals } from "@/lib/signals/past";

export type ImportSummary = {
  from: string;
  to: string;
  shiftsCount: number;
  totalPizzas: number;
  /** De más a menos vendido. */
  products: { product: string; units: number }[];
  /** Turnos que ya estaban cargados y se reemplazan. */
  replaced: { date: string; shift: Shift }[];
};

export type ImportResult =
  { ok: true; saved: boolean; summary: ImportSummary; warnings: string[] } | { ok: false; errors: CsvError[] };

export type LastLoad = { sales: LastSales | null; stockCountedAt: string | null };

/** Lo último que se cargó, para no importar dos veces lo mismo. Lanza si falla la base. */
export async function lastLoad(): Promise<LastLoad> {
  const [sales, ingredients] = await Promise.all([loadLastSales(), loadIngredients()]);
  const counts = ingredients.flatMap((i) => i.stockCountedAt ?? []).sort();
  return { sales, stockCountedAt: counts.at(-1) ?? null };
}

/**
 * Importa un CSV de ventas en dos pasos. Con confirm: false solo lo lee y dice
 * qué haría; con confirm: true lo vuelve a validar y lo guarda. Si hay un error
 * en cualquier fila no se guarda nada. Lanza si falla la base.
 */
export async function importSales(csv: string, confirm: boolean, now = new Date()): Promise<ImportResult> {
  const today = todayInBuenosAires(now);
  const [products, { hours }] = await Promise.all([loadAllProducts(), loadRestaurant()]);
  const { shifts, errors } = parseSalesCsv(
    csv,
    products.map((p) => p.name),
    today,
    SHIFTS.filter((shift) => notStarted(today, shift, hours, now)),
  );
  if (errors.length > 0) return { ok: false, errors };

  const from = shifts[0].date;
  const to = shifts[shifts.length - 1].date;
  const key = (s: { date: string; shift: Shift }) => `${s.date} ${s.shift}`;
  const stored = new Map((await loadStoredShifts(from, to)).map((s) => [key(s), s]));

  const units = new Map<string, number>();
  for (const s of shifts)
    for (const [product, n] of Object.entries(s.sales)) units.set(product, (units.get(product) ?? 0) + n);
  const summary: ImportSummary = {
    from,
    to,
    shiftsCount: shifts.length,
    totalPizzas: [...units.values()].reduce((a, b) => a + b, 0),
    products: [...units].map(([product, n]) => ({ product, units: n })).sort((a, b) => b.units - a.units),
    replaced: shifts.filter((s) => stored.has(key(s))).map(({ date, shift }) => ({ date, shift })),
  };
  if (!confirm) return { ok: true, saved: false, summary, warnings: [] };

  const signals = await gatherPastSignals([...new Set(shifts.map((s) => s.date))], today);
  const productIds = new Map(products.map((p) => [p.name, p.id]));
  let withoutWeather = 0;
  const records = shifts.map((s): ShiftRecord => {
    const previous = stored.get(key(s));
    const weather = signals.weather(s.date, s.shift);
    const holidayName = signals.holiday(s.date);
    if (!weather) withoutWeather++;
    const sales = Object.entries(s.sales).map(([product, n]) => ({ productId: productIds.get(product)!, units: n }));
    // El archivo reemplaza el turno entero: lo que antes tenía ventas y ahora no figura queda en 0.
    const listed = new Set(sales.map((x) => x.productId));
    for (const productId of previous?.productIds ?? []) if (!listed.has(productId)) sales.push({ productId, units: 0 });
    return {
      date: s.date,
      shift: s.shift,
      ordersCount: Math.round(Object.values(s.sales).reduce((a, b) => a + b, 0) / PIZZAS_PER_ORDER),
      temperatureC: weather?.temperatureC ?? 18,
      precipitationMm: weather?.precipitationMm ?? 0,
      isHoliday: holidayName !== null,
      holidayName,
      // Si no se consultaron los partidos, se conserva lo que ya decía el turno.
      isBigMatch: signals.bigMatch(s.date, s.shift) ?? previous?.isBigMatch ?? false,
      weatherSource: weather ? "open-meteo" : "simulated",
      sales,
    };
  });

  await saveShifts(records, new Set([...stored.values()].map((s) => s.id)));
  clearHistoryCache();
  const warnings = [...signals.warnings];
  if (withoutWeather > 0)
    warnings.push(
      `${withoutWeather === 1 ? "Un turno quedó" : `${withoutWeather} turnos quedaron`} sin clima real: se guardaron con 18 °C y sin lluvia.`,
    );
  return { ok: true, saved: true, summary, warnings };
}
