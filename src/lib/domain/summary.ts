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
  status: z.enum(["sobró", "faltó", "justo"]),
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

/** Diferencia de menos de esto (en proporción) cuenta como "justo". */
export const TOLERANCE = 0.05;

const round2 = (x: number) => Math.round(x * 100) / 100;
const pct = (diff: number, base: number) => (base > 0 ? Math.round((diff / base) * 1000) / 10 : null);

function ingredientUse(pizzas: Record<string, number>, recipes: Record<string, Record<string, number>>) {
  const use: Record<string, number> = {};
  for (const [product, units] of Object.entries(pizzas)) {
    for (const [ingredient, q] of Object.entries(recipes[product] ?? {})) use[ingredient] = (use[ingredient] ?? 0) + units * q;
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
  const products = [...new Set([...Object.keys(input.predicted), ...Object.keys(input.sold)])].map((product) => {
    const predicted = input.predicted[product] ?? 0;
    const sold = input.sold[product] ?? 0;
    // diff > 0: se vendió más de lo previsto.
    return { product, predicted, sold, diff: sold - predicted, diffPct: pct(sold - predicted, predicted) };
  });
  products.sort((a, b) => b.sold - a.sold);

  const planned = ingredientUse(input.predicted, input.recipes);
  const used = ingredientUse(input.sold, input.recipes);
  const ingredients = [...new Set([...Object.keys(planned), ...Object.keys(used)])].map((ingredient) => {
    const p = planned[ingredient] ?? 0;
    const u = used[ingredient] ?? 0;
    const diff = p - u; // > 0: se preparó para más de lo que se usó
    const status = Math.abs(diff) <= TOLERANCE * Math.max(p, u) ? "justo" : diff > 0 ? "sobró" : "faltó";
    return { ingredient, unit: input.units[ingredient] ?? "kg", planned: round2(p), used: round2(u), diff: round2(diff), status };
  });

  const totalPredicted = products.reduce((a, p) => a + p.predicted, 0);
  const totalSold = products.reduce((a, p) => a + p.sold, 0);
  return DailySummary.safeParse({
    date: input.date,
    shift: input.shift,
    predictedFrom: input.predictedFrom,
    totals: { predicted: totalPredicted, sold: totalSold, diffPct: pct(totalSold - totalPredicted, totalPredicted) },
    products,
    ingredients,
  });
}
