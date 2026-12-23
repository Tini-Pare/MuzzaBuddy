import { z } from "zod";
import type { BaseUnit } from "./units";

// Lo que se carga al dar de alta un producto. Las cantidades son por pizza y
// van en la unidad en que se guarda el insumo (kg, litros o unidades).

/** Por pizza no entra más que esto de un insumo: si aparece, se confundió la unidad. */
export const MAX_PER_PIZZA: Record<BaseUnit, number> = { kg: 2, l: 2, unidad: 50 };

const name = (max: number) =>
  z
    .string()
    .transform((t) => t.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(2).max(max));

const quantity = z.number().min(0.001).max(50);

export const NewProduct = z.object({
  name: name(40),
  recipe: z
    .array(
      z.union([
        z.object({ ingredientId: z.uuid(), quantity }),
        // Un insumo que el local todavía no compraba.
        z.object({ newIngredient: z.object({ name: name(40), unit: z.enum(["kg", "l", "unidad"]) }), quantity }),
      ]),
    )
    .min(1)
    .max(20),
});
export type NewProduct = z.infer<typeof NewProduct>;

/** En el formulario se escribe como en la cocina: gramos y mililitros. */
export const RECIPE_UNITS: Record<BaseUnit, { label: string; perBase: number }> = {
  kg: { label: "g", perBase: 1000 },
  l: { label: "ml", perBase: 1000 },
  unidad: { label: "u.", perBase: 1 },
};

/** "250" gramos → 0,25 kg. Acepta coma decimal; null si no es un número mayor que cero. */
export function toRecipeQuantity(text: string, unit: BaseUnit): number | null {
  const value = Number(text.trim().replace(",", "."));
  const quantity = Math.round((value / RECIPE_UNITS[unit].perBase) * 1000) / 1000;
  return Number.isFinite(quantity) && quantity > 0 ? quantity : null;
}
