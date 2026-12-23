import { loadIngredients, loadRecipes } from "@/lib/data/inventory";
import { saveShoppingList } from "@/lib/data/shoppingStore";
import type { Shift } from "@/lib/domain/dates";
import { buildShoppingPlan, DEFAULT_MARGIN, stockAnswer, sumPizzas, type ShoppingPlan } from "@/lib/domain/shopping";
import { forecastShift } from "@/lib/forecast";

export type ShoppingListResult =
  | ({
      ok: true;
      /** Respuesta a "¿me alcanza X?", solo si preguntaron por un insumo. */
      stockAnswer?: string;
      date: string;
      shifts: Shift[];
      pizzasByFlavor: Record<string, number>;
      listId: string | null;
      stockCountedAt: string | null;
      sources: string[];
      warnings: string[];
    } & ShoppingPlan)
  | { ok: false; reason: string };

/**
 * Recalcula la demanda (no confía en números que pase el modelo), arma la
 * lista con recetas y stock, y la guarda para compararla al cierre.
 */
export async function shoppingList(
  date: string,
  shifts: Shift[],
  margin = DEFAULT_MARGIN,
  conversationId: string | null = null,
  ingredient?: string,
): Promise<ShoppingListResult> {
  const forecasts = await Promise.all(shifts.map((s) => forecastShift(date, s)));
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
  const warnings = [...new Set(ok.flatMap((f) => [...f.warnings, ...f.notes]))];

  const counted = ingredients.map((i) => i.stockCountedAt).filter((d): d is string => d !== null).sort();
  const stockCountedAt = counted.at(-1) ?? null;
  if (!stockCountedAt) warnings.push("Nadie cargó el stock todavía: uso el stock inicial de la base. Decime qué tenés para afinar la lista.");

  let listId: string | null = null;
  try {
    listId = await saveShoppingList({
      conversationId,
      targetDate: date,
      shifts,
      forecast: Object.fromEntries(ok.map((f) => [f.shift, { totalPizzas: f.totalPizzas, products: f.products, conditions: f.conditions }])),
      plan,
      ingredientIds: Object.fromEntries(ingredients.map((i) => [i.name, i.id])),
    });
  } catch {
    warnings.push("No pude guardar la lista; al cierre del turno no voy a poder compararla.");
  }

  return {
    ok: true,
    ...(ingredient ? { stockAnswer: stockAnswer(plan, ingredient) } : {}),
    date,
    shifts,
    pizzasByFlavor,
    ...plan,
    listId,
    stockCountedAt,
    sources: [...new Set(ok.flatMap((f) => f.sources)), "recetas y stock del local"],
    warnings,
  };
}
