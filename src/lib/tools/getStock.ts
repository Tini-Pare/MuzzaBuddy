import { tool } from "ai";
import { z } from "zod";
import { loadIngredients, type Ingredient } from "@/lib/data/inventory";
import { dayLabel, todayInBuenosAires } from "@/lib/domain/dates";
import { INGREDIENT_ALIASES, matchName } from "@/lib/domain/names";
import type { BaseUnit } from "@/lib/domain/units";

export type StockListResult =
  | {
      ok: true;
      /** `countedOn` es el día del último conteo ("martes 22/12"), o null si nadie lo contó. */
      items: { ingredient: string; quantity: number; unit: BaseUnit; countedOn: string | null }[];
      note: string;
      sources: string[];
    }
  | { ok: false; reason: string };

/** El stock cargado, entero o de un solo insumo. Solo lee. */
export async function currentStock(ingredient?: string): Promise<StockListResult> {
  let ingredients: Ingredient[];
  try {
    ingredients = await loadIngredients();
  } catch {
    return { ok: false, reason: "no pude leer el stock del local" };
  }
  if (ingredient) {
    const names = ingredients.map((i) => i.name);
    const name = matchName(ingredient, names, INGREDIENT_ALIASES);
    ingredients = ingredients.filter((i) => i.name === name);
    if (ingredients.length === 0)
      return { ok: false, reason: `no tengo un insumo llamado "${ingredient}". Los que hay: ${names.join(", ")}` };
  }
  if (ingredients.length === 0) return { ok: false, reason: "todavía no hay insumos cargados" };
  return {
    ok: true,
    items: ingredients.map((i) => ({
      ingredient: i.name,
      quantity: i.stock,
      unit: i.unit,
      countedOn: i.stockCountedAt && dayLabel(todayInBuenosAires(new Date(i.stockCountedAt))),
    })),
    note: "Es el último conteo cargado: las ventas no lo descuentan.",
    sources: ["stock del local"],
  };
}

export const getStock = tool({
  description:
    'Dice qué stock hay cargado: "¿qué stock tengo?", "¿cuánta harina queda?". Solo lee, no cambia nada. ' +
    "Para saber si alcanza para un turno está buildShoppingList con ingredient, y para cargar un conteo, updateStock.",
  inputSchema: z.object({
    ingredient: z
      .string()
      .min(1)
      .max(80)
      .optional()
      .describe("Solo si preguntan por un insumo: el insumo como lo dijo el usuario. Sin esto devuelve todos"),
  }),
  execute: async ({ ingredient }) => currentStock(ingredient),
});
