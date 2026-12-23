import { insertProduct, loadIngredients } from "@/lib/data/inventory";
import { loadProducts } from "@/lib/data/sales";
import { INGREDIENT_ALIASES, matchName, normalize, PRODUCT_ALIASES } from "@/lib/domain/names";
import { MAX_PER_PIZZA, type NewProduct } from "@/lib/domain/recipe";

export type CreateProductResult = { ok: true; name: string } | { ok: false; reason: string };

/**
 * Da de alta un producto con su receta. Revisa lo que Zod no puede saber: que
 * el nombre no se confunda con otro y que los insumos existan. Lanza si falla la base.
 */
export async function createProduct(input: NewProduct): Promise<CreateProductResult> {
  const [products, ingredients] = await Promise.all([loadProducts(), loadIngredients()]);

  // Con la misma función que lee el chat y el CSV: "Muzza" ya se entiende como Muzzarella.
  const same = matchName(
    input.name,
    products.map((p) => p.name),
    PRODUCT_ALIASES,
  );
  if (same)
    return {
      ok: false,
      reason: `Ese nombre se confunde con ${same}, que ya está en la carta. Usá uno más específico.`,
    };

  const seen = new Set<string>();
  for (const item of input.recipe) {
    let ingredient;
    if ("ingredientId" in item) {
      ingredient = ingredients.find((i) => i.id === item.ingredientId);
      if (!ingredient)
        return { ok: false, reason: "Uno de los insumos ya no existe. Cerrá y volvé a abrir el formulario." };
    } else {
      ingredient = item.newIngredient;
      const known = matchName(
        ingredient.name,
        ingredients.map((i) => i.name),
        INGREDIENT_ALIASES,
      );
      if (known)
        return { ok: false, reason: `"${ingredient.name}" ya está cargado como ${known}: elegilo de la lista.` };
    }
    const key = normalize(ingredient.name);
    if (seen.has(key)) return { ok: false, reason: `${ingredient.name} está dos veces en la receta.` };
    seen.add(key);
    if (item.quantity > MAX_PER_PIZZA[ingredient.unit]) {
      return {
        ok: false,
        reason: `La cantidad de ${ingredient.name} es demasiado grande para una pizza. Revisá la unidad.`,
      };
    }
  }

  await insertProduct(input);
  return { ok: true, name: input.name };
}
