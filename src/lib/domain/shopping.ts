import { z } from "zod";
import { INGREDIENT_ALIASES, matchName } from "./names";
import type { BaseUnit } from "./units";

// Lista de compras y preparación, toda en código:
//   necesario = Σ pizzas previstas × receta
//   con margen = necesario × (1 + margen)
//   a comprar = con margen − stock, redondeado a la unidad de compra
// Lo que alcanza con el stock no se compra, pero se informa.

export const DEFAULT_MARGIN = 0.1;
/** Insumo que se prepara como salsa antes del turno. */
export const SAUCE_INGREDIENT = "Salsa de tomate";

export const ShoppingItem = z.object({
  ingredient: z.string(),
  unit: z.enum(["kg", "l", "unidad"]),
  required: z.number().nonnegative(),
  withMargin: z.number().nonnegative(),
  stock: z.number().nonnegative(),
  toBuy: z.number().nonnegative(),
  packs: z.number().int().nonnegative().nullable(),
  packLabel: z.string().nullable(),
});

export const ShoppingPlan = z.object({
  margin: z.number().min(0).max(1),
  totalPizzas: z.number().int().nonnegative(),
  buy: z.array(ShoppingItem),
  covered: z.array(ShoppingItem),
  prep: z.object({
    doughBalls: z.number().int().nonnegative(),
    sauceKg: z.number().nonnegative(),
  }),
});
export type ShoppingItem = z.infer<typeof ShoppingItem>;
export type ShoppingPlan = z.infer<typeof ShoppingPlan>;

export type StockInfo = {
  name: string;
  unit: BaseUnit;
  packSize: number | null;
  packLabel: string | null;
  stock: number;
};

const round2 = (x: number) => Math.round(x * 100) / 100;
/** Redondea hacia arriba con 1 decimal (kg, l) o a entero (unidades). */
const ceilTo = (x: number, unit: BaseUnit) => (unit === "unidad" ? Math.ceil(x - 1e-9) : Math.ceil(x * 10 - 1e-9) / 10);

export function buildShoppingPlan(
  pizzas: Record<string, number>,
  recipes: Record<string, Record<string, number>>,
  ingredients: StockInfo[],
  margin = DEFAULT_MARGIN,
): ShoppingPlan {
  const required: Record<string, number> = {};
  for (const [product, units] of Object.entries(pizzas)) {
    for (const [ingredient, perUnit] of Object.entries(recipes[product] ?? {})) {
      required[ingredient] = (required[ingredient] ?? 0) + units * perUnit;
    }
  }

  const buy: ShoppingItem[] = [];
  const covered: ShoppingItem[] = [];
  for (const ing of ingredients) {
    const need = required[ing.name] ?? 0;
    if (need === 0) continue;
    const withMargin = need * (1 + margin);
    const missing = withMargin - ing.stock;
    let toBuy = 0;
    let packs: number | null = null;
    if (missing > 0) {
      if (ing.packSize) {
        packs = Math.ceil(missing / ing.packSize - 1e-9);
        toBuy = packs * ing.packSize;
      } else {
        toBuy = ceilTo(missing, ing.unit);
      }
    }
    const item: ShoppingItem = {
      ingredient: ing.name,
      unit: ing.unit,
      required: round2(need),
      withMargin: round2(withMargin),
      stock: ing.stock,
      toBuy: round2(toBuy),
      packs,
      packLabel: ing.packLabel,
    };
    (toBuy > 0 ? buy : covered).push(item);
  }

  const totalPizzas = Object.values(pizzas).reduce((a, b) => a + b, 0);
  return ShoppingPlan.parse({
    margin,
    totalPizzas,
    buy,
    covered,
    prep: {
      doughBalls: Math.ceil(totalPizzas * (1 + margin) - 1e-9),
      sauceKg: ceilTo((required[SAUCE_INGREDIENT] ?? 0) * (1 + margin), "kg"),
    },
  });
}

/**
 * Contesta "¿me alcanza la harina?" con una frase ya armada: comparar el stock
 * con lo previsto es una cuenta, así que la hace el código y no el modelo.
 */
export function stockAnswer(plan: ShoppingPlan, input: string): string {
  const items = [...plan.buy, ...plan.covered];
  const name = matchName(
    input,
    items.map((i) => i.ingredient),
    INGREDIENT_ALIASES,
  );
  const item = items.find((i) => i.ingredient === name);
  if (!item) return `No puedo decir si alcanza: "${input}" no figura en las recetas de lo que se espera vender.`;

  const qty = (x: number) =>
    `${(item.unit === "unidad" ? Math.ceil(x - 1e-9) : x).toLocaleString("es-AR")} ${item.unit === "unidad" ? "unidades" : item.unit}`;
  const verdict =
    item.toBuy === 0 ? "Alcanza" : item.stock >= item.required ? "Alcanza justo, sin margen" : "No alcanza";
  const need = `${item.ingredient}: se estima usar ${qty(item.withMargin)} (con ${Math.round(plan.margin * 100)} % de margen) y hay ${qty(item.stock)}.`;
  const packs = item.packs && item.packLabel ? ` (${item.packs} × ${item.packLabel})` : "";
  const buy = item.toBuy > 0 ? ` Conviene comprar ${qty(item.toBuy)}${packs}.` : "";
  return `${verdict}. ${need}${buy}`;
}

/** Suma las pizzas por sabor de varios turnos. */
export function sumPizzas(forecasts: { products: { product: string; predicted: number }[] }[]): Record<string, number> {
  const total: Record<string, number> = {};
  for (const f of forecasts) for (const p of f.products) total[p.product] = (total[p.product] ?? 0) + p.predicted;
  return total;
}
