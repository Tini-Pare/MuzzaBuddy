import { z } from "zod";

// Cierre del turno: vendido contra previsto por sabor y qué insumos sobraron
// o faltaron. Pura y validada con Zod: si el objeto no cumple el schema no se
// muestra.

export const ProductLine = z.object({
  product: z.string(),
  predicted: z.number().int().nonnegative(),
  sold: z.number().int().nonnegative(),
  diff: z.number().int(),
  diffPct: z.number().nullable(),
});

export const IngredientLine = z.object({
  ingredient: z.string(),
  unit: z.enum(["kg", "l", "unidad"]),
  planned: z.number().nonnegative(),
  used: z.number().nonnegative(),
  diff: z.number(),
  status: z.enum(["sobrante estimado", "faltante estimado", "justo"]),
});

export const DailySummary = z.object({
  date: z.iso.date(),
  shift: z.enum(["mediodia", "noche"]),
  predictedFrom: z.enum(["lista guardada", "calculado ahora"]),
  totals: z.object({ predicted: z.number().int(), sold: z.number().int(), diffPct: z.number().nullable() }),
  products: z.array(ProductLine),
  ingredients: z.array(IngredientLine),
});
export type DailySummary = z.infer<typeof DailySummary>;

/** Resumen del día: los turnos cargados y la suma de lo vendido y lo previsto. */
export const DaySummary = DailySummary.omit({ shift: true, predictedFrom: true }).extend({
  shifts: z.array(DailySummary).min(1).max(2),
});
export type DaySummary = z.infer<typeof DaySummary>;

/** Diferencia de menos de esto (en proporción) cuenta como "justo". */
export const TOLERANCE = 0.05;

const round2 = (x: number) => Math.round(x * 100) / 100;
const pct = (diff: number, base: number) => (base > 0 ? Math.round((diff / base) * 1000) / 10 : null);

function productLine(product: string, predicted: number, sold: number) {
  // diff > 0: se vendió más de lo previsto.
  return { product, predicted, sold, diff: sold - predicted, diffPct: pct(sold - predicted, predicted) };
}

function ingredientLine(ingredient: string, unit: "kg" | "l" | "unidad", planned: number, used: number) {
  const diff = planned - used; // > 0: se preparó para más de lo que se usó
  const status =
    Math.abs(diff) <= TOLERANCE * Math.max(planned, used)
      ? "justo"
      : diff > 0
        ? "sobrante estimado"
        : "faltante estimado";
  return { ingredient, unit, planned: round2(planned), used: round2(used), diff: round2(diff), status };
}

function totalsOf(products: { predicted: number; sold: number }[]) {
  const predicted = products.reduce((a, p) => a + p.predicted, 0);
  const sold = products.reduce((a, p) => a + p.sold, 0);
  return { predicted, sold, diffPct: pct(sold - predicted, predicted) };
}

/**
 * Qué sabores quedaron más cerca y más lejos de lo previsto, en %. Lo calcula el código:
 * el modelo, mirando la tabla, nombraba el equivocado. Vacío si no hay con qué comparar.
 */
export function flavorHighlights(products: z.infer<typeof ProductLine>[]) {
  const gap = (p: { diffPct: number | null }) => Math.abs(p.diffPct ?? 0);
  const comparable = products.filter((p) => p.diffPct !== null);
  const gaps = comparable.map(gap);
  const [min, max] = [Math.min(...gaps), Math.max(...gaps)];
  if (comparable.length < 2 || min === max) return {};
  const at = (value: number) =>
    comparable
      .filter((p) => gap(p) === value)
      .map(({ product, sold, predicted, diffPct }) => ({ product, sold, predicted, diffPct }));
  return { closest: at(min), farthest: at(max) };
}

function ingredientUse(pizzas: Record<string, number>, recipes: Record<string, Record<string, number>>) {
  const use: Record<string, number> = {};
  for (const [product, units] of Object.entries(pizzas)) {
    for (const [ingredient, q] of Object.entries(recipes[product] ?? {}))
      use[ingredient] = (use[ingredient] ?? 0) + units * q;
  }
  return use;
}

export function buildDailySummary(input: {
  date: string;
  shift: "mediodia" | "noche";
  predictedFrom: "lista guardada" | "calculado ahora";
  predicted: Record<string, number>;
  sold: Record<string, number>;
  recipes: Record<string, Record<string, number>>;
  units: Record<string, "kg" | "l" | "unidad">;
}) {
  const products = [...new Set([...Object.keys(input.predicted), ...Object.keys(input.sold)])].map((product) =>
    productLine(product, input.predicted[product] ?? 0, input.sold[product] ?? 0),
  );
  products.sort((a, b) => b.sold - a.sold);

  const planned = ingredientUse(input.predicted, input.recipes);
  const used = ingredientUse(input.sold, input.recipes);
  const ingredients = [...new Set([...Object.keys(planned), ...Object.keys(used)])].map((ingredient) =>
    ingredientLine(ingredient, input.units[ingredient] ?? "kg", planned[ingredient] ?? 0, used[ingredient] ?? 0),
  );

  return DailySummary.safeParse({
    date: input.date,
    shift: input.shift,
    predictedFrom: input.predictedFrom,
    totals: totalsOf(products),
    products,
    ingredients,
  });
}

/** Suma los turnos de un día por sabor y por insumo. Los porcentajes se recalculan sobre la suma, no se promedian. */
export function buildDaySummary(date: string, shifts: DailySummary[]) {
  const products = new Map<string, { predicted: number; sold: number }>();
  const ingredients = new Map<string, { unit: "kg" | "l" | "unidad"; planned: number; used: number }>();
  for (const s of shifts) {
    for (const p of s.products) {
      const sum = products.get(p.product) ?? { predicted: 0, sold: 0 };
      products.set(p.product, { predicted: sum.predicted + p.predicted, sold: sum.sold + p.sold });
    }
    for (const i of s.ingredients) {
      const sum = ingredients.get(i.ingredient) ?? { unit: i.unit, planned: 0, used: 0 };
      ingredients.set(i.ingredient, { unit: i.unit, planned: sum.planned + i.planned, used: sum.used + i.used });
    }
  }
  const lines = [...products]
    .map(([product, p]) => productLine(product, p.predicted, p.sold))
    .sort((a, b) => b.sold - a.sold);
  return DaySummary.safeParse({
    date,
    shifts,
    totals: totalsOf(lines),
    products: lines,
    ingredients: [...ingredients].map(([ingredient, i]) => ingredientLine(ingredient, i.unit, i.planned, i.used)),
  });
}
