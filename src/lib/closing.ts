import { clearHistoryCache } from "@/lib/data/history";
import { loadIngredients, loadRecipes } from "@/lib/data/inventory";
import { loadRestaurant } from "@/lib/data/restaurant";
import { loadAllProducts, loadShiftSales, saveShift, type Product } from "@/lib/data/sales";
import { loadLatestShoppingList } from "@/lib/data/shoppingStore";
import { notStarted, SHIFT_NAMES, SHIFTS, type Shift, type ShiftHours } from "@/lib/domain/dates";
import { matchName, PRODUCT_ALIASES } from "@/lib/domain/names";
import { buildDailySummary, buildDaySummary, type DailySummary, type DaySummary } from "@/lib/domain/summary";
import { forecastShift } from "@/lib/forecast";
import { gatherSignals } from "@/lib/signals/gather";

/** Pizzas por pedido del historial: sirve para estimar los pedidos si no los dicen. */
export const PIZZAS_PER_ORDER = 1.7;

export type SaleInput = { product: string; units: number };

export type SaveSalesResult =
  | {
      ok: true;
      saved: boolean;
      date: string;
      shift: Shift;
      understood: { input: string; product: string; units: number }[];
      notRecognized: { input: string; reason: string }[];
      totalPizzas: number;
      ordersCount: number;
      ordersEstimated: boolean;
      warnings: string[];
      nextStep: string;
    }
  | { ok: false; reason: string };

export function resolveSales(sales: SaleInput[], products: Product[]) {
  const names = products.map((p) => p.name);
  const byProduct = new Map<string, { id: string; product: string; units: number; inputs: string[] }>();
  const notRecognized: { input: string; reason: string }[] = [];
  for (const s of sales) {
    const label = `${s.units} ${s.product}`;
    const name = matchName(s.product, names, PRODUCT_ALIASES);
    const product = products.find((p) => p.name === name);
    if (!product) {
      notRecognized.push({ input: label, reason: `no tengo un sabor llamado "${s.product}"` });
      continue;
    }
    const prev = byProduct.get(product.id);
    if (prev) {
      prev.units += s.units; // "20 muzzas ... y 5 muzzas más"
      prev.inputs.push(label);
    } else byProduct.set(product.id, { id: product.id, product: product.name, units: s.units, inputs: [label] });
  }
  return { lines: [...byProduct.values()], notRecognized };
}

export async function saveShiftSales(
  date: string,
  shift: Shift,
  sales: SaleInput[],
  orders: number | undefined,
  confirm: boolean,
  now = new Date(),
): Promise<SaveSalesResult> {
  let products: Product[], hours: ShiftHours, stored: Record<string, number> | null;
  try {
    [products, { hours }, stored] = await Promise.all([
      loadAllProducts(),
      loadRestaurant(),
      loadShiftSales(date, shift),
    ]);
  } catch {
    return { ok: false, reason: "no pude leer los datos del local" };
  }
  if (notStarted(date, shift, hours, now))
    return { ok: false, reason: "no se pueden cargar ventas de un turno que todavía no empezó" };

  const { lines, notRecognized } = resolveSales(sales, products);
  const totalPizzas = lines.reduce((a, l) => a + l.units, 0);
  const ordersEstimated = orders === undefined;
  const ordersCount = orders ?? Math.round(totalPizzas / PIZZAS_PER_ORDER);
  const understood = lines.map((l) => ({ input: l.inputs.join(" + "), product: l.product, units: l.units }));
  const base = { date, shift, understood, notRecognized, totalPizzas, ordersCount, ordersEstimated };

  if (!confirm || lines.length === 0) {
    const warnings: string[] = [];
    if (stored) {
      const before = Object.values(stored).reduce((a, units) => a + units, 0);
      warnings.push(`Ese turno ya tenía ${before} pizzas cargadas: si se confirma, estas ventas las reemplazan.`);
    }
    if (ordersEstimated)
      warnings.push(`No me dijiste los pedidos: estimo ${ordersCount} (${PIZZAS_PER_ORDER} pizzas por pedido).`);
    return {
      ok: true,
      saved: false,
      ...base,
      warnings,
      nextStep:
        lines.length === 0
          ? "No entendí ningún sabor: pedí que lo diga de otra forma."
          : "Repetí lo que entendiste y pedí confirmación antes de guardar.",
    };
  }

  // Se guarda el clima, feriado y partido reales del turno para que la próxima predicción aprenda de él.
  const signals = await gatherSignals(date, shift);
  const weather = signals.weather;
  const warnings = [...signals.warnings];
  if (!weather.ok) warnings.push("Guardé el turno con temperatura de 18 °C y sin lluvia, marcado como clima simulado.");

  // Al reemplazar un turno, los sabores que ya no están quedan en 0 (igual que al importar).
  const listed = new Set(lines.map((l) => l.product));
  const removed = products.filter((p) => stored?.[p.name] && !listed.has(p.name));

  try {
    await saveShift({
      date,
      shift,
      ordersCount,
      temperatureC: weather.ok ? weather.temperatureC : 18,
      precipitationMm: weather.ok ? weather.precipitationMm : 0,
      isHoliday: signals.conditions.holiday,
      holidayName: signals.holiday.ok ? signals.holiday.name : null,
      isBigMatch: signals.conditions.bigMatch,
      weatherSource: weather.ok ? "open-meteo" : "simulated",
      sales: [
        ...lines.map((l) => ({ productId: l.id, units: l.units })),
        ...removed.map((p) => ({ productId: p.id, units: 0 })),
      ],
    });
  } catch {
    return { ok: false, reason: "no pude guardar las ventas en la base" };
  }
  clearHistoryCache();
  return { ok: true, saved: true, ...base, warnings, nextStep: "Ventas guardadas. Ofrecé el resumen del turno." };
}

export type SummaryResult =
  ({ ok: true; listId: string | null; sources: string[] } & DailySummary) | { ok: false; reason: string };

export type DaySummaryResult =
  ({ ok: true; sources: string[]; warnings: string[] } & DaySummary) | { ok: false; reason: string };

export async function dailySummary(date: string, shift: Shift): Promise<SummaryResult> {
  let sold, list, recipes, ingredients;
  try {
    [sold, list, recipes, ingredients] = await Promise.all([
      loadShiftSales(date, shift),
      loadLatestShoppingList(date, shift),
      loadRecipes(),
      loadIngredients(),
    ]);
  } catch {
    return { ok: false, reason: "no pude leer los datos del turno de la base" };
  }
  if (!sold) return { ok: false, reason: "todavía no se cargaron las ventas de ese turno" };

  let predicted: Record<string, number>;
  let predictedFrom: "lista guardada" | "calculado ahora";
  const saved = (
    list?.forecast as Record<string, { products?: { product: string; predicted: number }[] }> | undefined
  )?.[shift];
  if (saved?.products) {
    predicted = Object.fromEntries(saved.products.map((p) => [p.product, p.predicted]));
    predictedFrom = "lista guardada";
  } else {
    // Sin lista guardada, se predice ahora con el historial anterior a ese día.
    const forecast = await forecastShift(date, shift);
    if (!forecast.ok) return { ok: false, reason: forecast.reason };
    predicted = Object.fromEntries(forecast.products.map((p) => [p.product, p.predicted]));
    predictedFrom = "calculado ahora";
  }

  const result = buildDailySummary({
    date,
    shift,
    predictedFrom,
    predicted,
    sold,
    recipes,
    units: Object.fromEntries(ingredients.map((i) => [i.name, i.unit])),
  });
  if (!result.success) return { ok: false, reason: "el resumen no pasó la validación y no lo muestro" };
  return { ok: true, ...result.data, listId: list?.id ?? null, sources: ["ventas, recetas y listas del local"] };
}

/** Resumen del día cuando no se aclara el turno. Si falta cargar uno, muestra el otro y avisa. */
export async function daySummary(date: string): Promise<DaySummaryResult> {
  const results = await Promise.all(SHIFTS.map(async (shift) => ({ shift, summary: await dailySummary(date, shift) })));
  const shifts = results.flatMap(({ summary }) => (summary.ok ? [summary] : []));
  const failed = results.flatMap(({ shift, summary }) => (summary.ok ? [] : [{ shift, reason: summary.reason }]));
  if (shifts.length === 0) return { ok: false, reason: [...new Set(failed.map((f) => f.reason))].join("; ") };

  const result = buildDaySummary(date, shifts);
  if (!result.success) return { ok: false, reason: "el resumen no pasó la validación y no lo muestro" };
  return {
    ok: true,
    ...result.data,
    sources: [...new Set(shifts.flatMap((s) => s.sources))],
    warnings: failed.map((f) => `El total no incluye el turno ${SHIFT_NAMES[f.shift]}: ${f.reason}.`),
  };
}
