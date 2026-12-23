import { loadIngredients, loadRecipes } from "@/lib/data/inventory";
import { loadRestaurant } from "@/lib/data/restaurant";
import { saveShoppingList } from "@/lib/data/shoppingStore";
import { dayLabel, finishedToday, SHIFT_NAMES, SHIFTS, type Shift } from "@/lib/domain/dates";
import { CONDITION_LABELS, CONDITIONS } from "@/lib/domain/demand";
import { buildShoppingPlan, DEFAULT_MARGIN, stockAnswer, sumPizzas, type ShoppingPlan } from "@/lib/domain/shopping";
import { forecastShift, type ForecastOutcome } from "@/lib/forecast";

type ShiftForecast = Extract<ForecastOutcome, { ok: true }>;

/** Un día a cubrir y sus turnos. El modelo elige cuáles según lo que le piden. */
export type DayShifts = { date: string; shifts: Shift[] };

/** Lo previsto para un día de la lista y qué lo mueve. */
export type ShoppingDay = DayShifts & {
  /** "viernes 25/12" */
  label: string;
  totalPizzas: number;
  /** Pizzas de un día igual sin lluvia, frío, feriado ni partido. */
  normalPizzas: number;
  /** Condiciones de ese día: "feriado (Navidad)", "lluvia (noche)". */
  reasons: string[];
  prep: ShoppingPlan["prep"];
};

export type ShoppingListResult =
  | ({
      ok: true;
      /** Respuesta a "¿me alcanza X?", solo si preguntaron por un insumo. */
      stockAnswer?: string;
      /** Un elemento por día. Las compras no están acá: son una sola lista, en `buy`. */
      days: ShoppingDay[];
      pizzasByFlavor: Record<string, number>;
      listId: string | null;
      stockCountedAt: string | null;
      sources: string[];
      warnings: string[];
    } & ShoppingPlan)
  | { ok: false; reason: string };

/** Ordena los días y junta los turnos si una fecha vino repetida, para no contarla dos veces. */
function normalizeDays(days: DayShifts[]): DayShifts[] {
  const dates = [...new Set(days.map((d) => d.date))].sort();
  return dates.map((date) => {
    const asked = days.filter((d) => d.date === date).flatMap((d) => d.shifts);
    return { date, shifts: SHIFTS.filter((s) => asked.includes(s)) };
  });
}

/** Saca los turnos de hoy que ya terminaron: para esos no hay nada que comprar. */
async function skipFinished(days: DayShifts[]): Promise<{ pending: DayShifts[]; notes: string[] }> {
  let hours;
  try {
    ({ hours } = await loadRestaurant());
  } catch {
    return { pending: days, notes: ["No pude leer los horarios del local: puede haber un turno de hoy que ya terminó."] };
  }
  const isOver = (date: string, shift: Shift) => finishedToday(date, shift, hours);
  return {
    pending: days.map((d) => ({ ...d, shifts: d.shifts.filter((s) => !isOver(d.date, s)) })).filter((d) => d.shifts.length > 0),
    notes: days.flatMap((d) => d.shifts.filter((s) => isOver(d.date, s)).map((s) => `El turno ${SHIFT_NAMES[s]} de hoy ya terminó: no lo incluí.`)),
  };
}

/** Condiciones que se dan en un día. Aclara el turno si no se dan en todos. */
function dayReasons(forecasts: ShiftForecast[]): string[] {
  return CONDITIONS.flatMap((c) => {
    const affected = forecasts.filter((f) => f.conditions[c]);
    if (affected.length === 0) return [];
    const { holiday } = affected[0].signals;
    const details = [
      ...(c === "holiday" && holiday.ok && holiday.name ? [holiday.name] : []),
      ...(affected.length < forecasts.length ? affected.map((f) => SHIFT_NAMES[f.shift]) : []),
    ];
    return [details.length ? `${CONDITION_LABELS[c]} (${details.join(", ")})` : CONDITION_LABELS[c]];
  });
}

/**
 * Recalcula la demanda (no confía en números que pase el modelo), arma la
 * lista con recetas y stock, y la guarda para compararla al cierre.
 *
 * Con varios días, cada uno se predice con su propio clima, feriado y partidos.
 * Después se suman las pizzas y se arma una sola lista: así el stock se descuenta
 * una vez y se redondea a bolsas o barras sobre el total, no por día.
 */
export async function shoppingList(
  requested: DayShifts[],
  margin = DEFAULT_MARGIN,
  conversationId: string | null = null,
  ingredient?: string,
): Promise<ShoppingListResult> {
  const { pending: wanted, notes } = await skipFinished(normalizeDays(requested));
  if (wanted.length === 0) return { ok: false, reason: "los turnos pedidos ya terminaron" };
  const forecasts = await Promise.all(wanted.flatMap((d) => d.shifts.map((s) => forecastShift(d.date, s))));
  const failed = forecasts.find((f) => !f.ok);
  if (failed && !failed.ok) return { ok: false, reason: failed.reason };
  const ok = forecasts.flatMap((f) => (f.ok ? [f] : []));

  let ingredients, recipes;
  try {
    [ingredients, recipes] = await Promise.all([loadIngredients(), loadRecipes()]);
  } catch {
    return { ok: false, reason: "no pude leer las recetas o el stock de la base" };
  }

  const pizzasByFlavor = sumPizzas(ok);
  const plan = buildShoppingPlan(pizzasByFlavor, recipes, ingredients, margin);
  const byDay = wanted.map((d) => ({ ...d, forecasts: ok.filter((f) => f.date === d.date) }));
  const days = byDay.map(({ date, shifts, forecasts: own }): ShoppingDay => {
    const { totalPizzas, prep } = buildShoppingPlan(sumPizzas(own), recipes, ingredients, margin);
    const normalPizzas = Math.round(own.flatMap((f) => f.products).reduce((a, p) => a + p.base, 0));
    return { date, shifts, label: dayLabel(date), totalPizzas, normalPizzas, reasons: dayReasons(own), prep };
  });
  // Con varios días, cada aviso dice de cuál es.
  const warnings = [...notes, ...new Set(ok.flatMap((f) => [...f.warnings, ...f.notes].map((w) => (wanted.length > 1 ? `${dayLabel(f.date)}: ${w}` : w))))];

  const counted = ingredients.map((i) => i.stockCountedAt).filter((d): d is string => d !== null).sort();
  const stockCountedAt = counted.at(-1) ?? null;
  if (!stockCountedAt) warnings.push("Nadie cargó el stock todavía: uso el stock inicial de la base. Decime qué tenés para afinar la lista.");

  let listId: string | null = null;
  try {
    listId = await saveShoppingList({
      conversationId,
      days: byDay.map((d) => ({
        date: d.date,
        shifts: d.shifts,
        forecast: Object.fromEntries(d.forecasts.map((f) => [f.shift, { totalPizzas: f.totalPizzas, products: f.products, conditions: f.conditions }])),
      })),
      plan,
      ingredientIds: Object.fromEntries(ingredients.map((i) => [i.name, i.id])),
    });
  } catch {
    warnings.push("No pude guardar la lista; al cierre del turno no voy a poder compararla.");
  }

  return {
    ok: true,
    ...(ingredient ? { stockAnswer: stockAnswer(plan, ingredient) } : {}),
    days,
    pizzasByFlavor,
    ...plan,
    listId,
    stockCountedAt,
    sources: [...new Set(ok.flatMap((f) => f.sources)), "recetas y stock del local"],
    warnings,
  };
}
