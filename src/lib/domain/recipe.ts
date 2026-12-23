import { z } from "zod";
import { formatAmount, parseAmount, type BaseUnit } from "./units";

// Lo que se carga al dar de alta un producto o editar su receta. Las cantidades son por pizza y
// van en la unidad en que se guarda el insumo (kg, litros o unidades).

/** Por pizza no entra más que esto de un insumo: si aparece, se confundió la unidad. */
export const MAX_PER_PIZZA: Record<BaseUnit, number> = { kg: 2, l: 2, unidad: 50 };

/** Insumos por receta, como máximo. */
export const MAX_ITEMS = 20;

const name = (max: number) =>
  z
    .string()
    .transform((t) => t.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(2).max(max));

const quantity = z.number().min(0.001).max(50);

const Recipe = z
  .array(
    z.union([
      z.object({ ingredientId: z.uuid(), quantity }),
      // Un insumo que el local todavía no compraba.
      z.object({ newIngredient: z.object({ name: name(40), unit: z.enum(["kg", "l", "unidad"]) }), quantity }),
    ]),
  )
  .min(1)
  .max(MAX_ITEMS);
export type Recipe = z.infer<typeof Recipe>;

export const NewProduct = z.object({ name: name(40), recipe: Recipe });
export type NewProduct = z.infer<typeof NewProduct>;

/** Al editar se manda la receta completa: lo que no viene, se quita. */
export const RecipeChange = z.object({ recipe: Recipe });

/** La carta con sus recetas, para verlas y editarlas. */
export type MenuIngredient = { id: string; name: string; unit: BaseUnit };
export type MenuProduct = {
  id: string;
  name: string;
  /** false: salió de la carta, pero se conservan su receta y sus ventas. */
  active: boolean;
  recipe: { ingredientId: string; quantity: number }[];
};
export type Menu = { products: MenuProduct[]; ingredients: MenuIngredient[] };

/** En el formulario se escribe como en la cocina: gramos y mililitros. */
export const RECIPE_UNITS: Record<BaseUnit, { label: string; perBase: number }> = {
  kg: { label: "g", perBase: 1000 },
  l: { label: "ml", perBase: 1000 },
  unidad: { label: "u.", perBase: 1 },
};

/** "250" gramos → 0,25 kg. Null si no es un número mayor que cero. */
export function toRecipeQuantity(text: string, unit: BaseUnit): number | null {
  const value = parseAmount(text);
  if (value === null) return null;
  const quantity = Math.round((value / RECIPE_UNITS[unit].perBase) * 1000) / 1000;
  return quantity > 0 ? quantity : null;
}

/** Al revés, para mostrarla: 0,25 kg → "250"; con decimales, "12,5". */
export function fromRecipeQuantity(quantity: number, unit: BaseUnit): string {
  return formatAmount(quantity * RECIPE_UNITS[unit].perBase);
}
