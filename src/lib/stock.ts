import { loadIngredients, saveStock, type Ingredient } from "@/lib/data/inventory";
import { INGREDIENT_ALIASES, matchName } from "@/lib/domain/names";
import { toBaseUnit } from "@/lib/domain/units";

export type StockItemInput = { ingredient: string; quantity: number; unit: string };

export type StockLine = { input: string; ingredient: string; quantity: number; unit: string; previous: number };
export type StockProblem = { input: string; reason: string };

/** Interpreta lo que dijo el encargado contra los insumos de la base. */
export function resolveStock(items: StockItemInput[], ingredients: Ingredient[]) {
  const names = ingredients.map((i) => i.name);
  const understood: (StockLine & { id: string })[] = [];
  const problems: StockProblem[] = [];
  for (const item of items) {
    const label = `${item.quantity} ${item.unit} de ${item.ingredient}`;
    const name = matchName(item.ingredient, names, INGREDIENT_ALIASES);
    const ingredient = ingredients.find((i) => i.name === name);
    if (!ingredient) {
      problems.push({ input: label, reason: `no tengo un insumo llamado "${item.ingredient}"` });
      continue;
    }
    const converted = toBaseUnit(item.quantity, item.unit, ingredient);
    if (!converted.ok) {
      problems.push({ input: label, reason: converted.reason });
      continue;
    }
    understood.push({
      id: ingredient.id,
      input: label,
      ingredient: ingredient.name,
      quantity: converted.quantity,
      unit: ingredient.unit,
      previous: ingredient.stock,
    });
  }
  return { understood, problems };
}

export type StockResult =
  | { ok: true; saved: boolean; understood: StockLine[]; notRecognized: StockProblem[]; nextStep: string }
  | { ok: false; reason: string };

/**
 * Dos pasos: con confirm = false solo devuelve lo que entendió para que el bot
 * lo repita; con confirm = true lo guarda. Lo que no reconoce nunca se guarda.
 */
export async function updateStock(items: StockItemInput[], confirm: boolean): Promise<StockResult> {
  let ingredients: Ingredient[];
  try {
    ingredients = await loadIngredients();
  } catch {
    return { ok: false, reason: "no pude leer los insumos de la base" };
  }
  const { understood, problems } = resolveStock(items, ingredients);
  const clean: StockLine[] = understood.map((u) => ({
    input: u.input,
    ingredient: u.ingredient,
    quantity: u.quantity,
    unit: u.unit,
    previous: u.previous,
  }));

  if (!confirm || understood.length === 0) {
    return {
      ok: true,
      saved: false,
      understood: clean,
      notRecognized: problems,
      nextStep:
        understood.length === 0
          ? "No entendí ningún insumo: pedí que lo diga de otra forma."
          : "Repetí lo que entendiste y pedí confirmación antes de guardar.",
    };
  }
  try {
    await saveStock(understood.map((u) => ({ id: u.id, quantity: u.quantity })));
  } catch {
    return { ok: false, reason: "no pude guardar el stock en la base" };
  }
  return { ok: true, saved: true, understood: clean, notRecognized: problems, nextStep: "Stock guardado." };
}
