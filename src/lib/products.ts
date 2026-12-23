import { insertProduct, loadIngredients, loadRecipes, saveRecipe, type Ingredient } from "@/lib/data/inventory";
import { loadAllProducts, loadProducts } from "@/lib/data/sales";
import { INGREDIENT_ALIASES, matchName, normalize, PRODUCT_ALIASES } from "@/lib/domain/names";
import { MAX_PER_PIZZA, type Menu, type NewProduct, type Recipe } from "@/lib/domain/recipe";

export type SaveProductResult = { ok: true; name: string } | { ok: false; reason: string };

/** Los productos con su receta y todos los insumos, para el formulario. Lanza si falla la base. */
export async function loadMenu(): Promise<Menu> {
  const [products, ingredients, recipes] = await Promise.all([loadAllProducts(), loadIngredients(), loadRecipes()]);
  return {
    products: products.map(({ id, name, active }) => ({
      id,
      name,
      active,
      recipe: ingredients.flatMap((i) => {
        const quantity = recipes[name]?.[i.name];
        return quantity === undefined ? [] : [{ ingredientId: i.id, quantity }];
      }),
    })),
    ingredients: ingredients.map(({ id, name, unit }) => ({ id, name, unit })),
  };
}

/**
 * Da de alta un producto con su receta. Revisa lo que Zod no puede saber: que
 * el nombre no se confunda con otro y que los insumos existan. Lanza si falla la base.
 */
export async function createProduct(input: NewProduct): Promise<SaveProductResult> {
  const [products, ingredients] = await Promise.all([loadAllProducts(), loadIngredients()]);

  // Con la misma función que lee el chat y el CSV: "Muzza" ya se entiende como Muzzarella.
  const same = matchName(
    input.name,
    products.map((p) => p.name),
    PRODUCT_ALIASES,
  );
  if (same) {
    const reason = products.some((p) => p.name === same && p.active)
      ? `Ese nombre se confunde con ${same}, que ya está en la carta. Usá uno más específico.`
      : `Ese nombre se confunde con ${same}, que está fuera de la carta. Podés volver a ponerla desde la lista.`;
    return { ok: false, reason };
  }

  const reason = recipeProblem(input.recipe, ingredients);
  if (reason) return { ok: false, reason };

  await insertProduct(input);
  return { ok: true, name: input.name };
}

/** Cambia la receta de un producto por otra. Devuelve null si el producto no existe. Lanza si falla la base. */
export async function updateRecipe(productId: string, recipe: Recipe): Promise<SaveProductResult | null> {
  const [products, ingredients] = await Promise.all([loadProducts(), loadIngredients()]);
  const product = products.find((p) => p.id === productId);
  if (!product) return null;

  const reason = recipeProblem(recipe, ingredients);
  if (reason) return { ok: false, reason };

  await saveRecipe(productId, recipe);
  return { ok: true, name: product.name };
}

/** Qué está mal en la receta, o null si se puede guardar. */
function recipeProblem(recipe: Recipe, ingredients: Ingredient[]): string | null {
  const seen = new Set<string>();
  for (const item of recipe) {
    let ingredient;
    if ("ingredientId" in item) {
      ingredient = ingredients.find((i) => i.id === item.ingredientId);
      if (!ingredient) return "Uno de los insumos ya no existe. Cerrá y volvé a abrir el formulario.";
    } else {
      ingredient = item.newIngredient;
      const known = matchName(
        ingredient.name,
        ingredients.map((i) => i.name),
        INGREDIENT_ALIASES,
      );
      if (known) return `"${ingredient.name}" ya está cargado como ${known}: elegilo de la lista.`;
    }
    const key = normalize(ingredient.name);
    if (seen.has(key)) return `${ingredient.name} está dos veces en la receta.`;
    seen.add(key);
    if (item.quantity > MAX_PER_PIZZA[ingredient.unit]) {
      return `La cantidad de ${ingredient.name} es demasiado grande para una pizza. Revisá la unidad.`;
    }
  }
  return null;
}
