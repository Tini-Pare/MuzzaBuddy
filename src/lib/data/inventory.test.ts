import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveRecipe } from "./inventory";

// Una tabla recipe_items en memoria. `failDelete` hace fallar ese borrado.
type Row = { product_id: string; ingredient_id: string; quantity: number };
let recipe: Row[];
let ingredients: string[];
let failDelete: boolean;

vi.mock("@/lib/supabase", () => ({
  DEMO_RESTAURANT_ID: "r",
  getSupabase: () => ({
    from: (table: string) =>
      table === "ingredients"
        ? {
            insert: () => ({
              select: () => ({
                single: async () => {
                  ingredients.push("nuevo");
                  return { data: { id: "nuevo" }, error: null };
                },
              }),
            }),
            delete: () => ({
              in: async (_: string, ids: string[]) => {
                ingredients = ingredients.filter((i) => !ids.includes(i));
                return { error: null };
              },
            }),
          }
        : {
            select: () => ({ eq: async () => ({ data: [...recipe], error: null }) }),
            upsert: async (rows: Row[]) => {
              for (const row of rows)
                recipe = [...recipe.filter((r) => r.ingredient_id !== row.ingredient_id), { ...row }];
              return { error: null };
            },
            delete: () => ({
              eq: () => ({
                not: async (_: string, __: string, list: string) => {
                  if (failDelete) {
                    failDelete = false;
                    return { error: new Error("sin conexión") };
                  }
                  recipe = recipe.filter((r) => list.slice(1, -1).split(",").includes(r.ingredient_id));
                  return { error: null };
                },
              }),
            }),
          },
  }),
}));

const row = (ingredient_id: string, quantity: number): Row => ({ product_id: "p1", ingredient_id, quantity });
const change = [
  { ingredientId: "harina", quantity: 0.3 },
  { newIngredient: { name: "Rúcula", unit: "kg" as const }, quantity: 0.04 },
];

beforeEach(() => {
  recipe = [row("harina", 0.25), row("jamon", 0.12)];
  ingredients = ["harina", "jamon"];
  failDelete = false;
});

describe("saveRecipe", () => {
  it("cambia cantidades, suma lo nuevo y quita lo que ya no va", async () => {
    await saveRecipe("p1", change);
    expect(recipe).toEqual([row("harina", 0.3), row("nuevo", 0.04)]);
  });

  it("si falla a la mitad, vuelve a la receta anterior y no deja insumos sueltos", async () => {
    failDelete = true;
    await expect(saveRecipe("p1", change)).rejects.toThrow("sin conexión");
    expect(recipe).toEqual([row("harina", 0.25), row("jamon", 0.12)]);
    expect(ingredients).toEqual(["harina", "jamon"]);
  });
});
