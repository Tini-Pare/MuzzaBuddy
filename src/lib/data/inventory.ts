import type { NewProduct, Recipe } from "@/lib/domain/recipe";
import type { BaseUnit } from "@/lib/domain/units";
import { DEMO_RESTAURANT_ID, getSupabase } from "@/lib/supabase";

export type Ingredient = {
  id: string;
  name: string;
  unit: BaseUnit;
  packSize: number | null;
  packLabel: string | null;
  stock: number;
  stockCountedAt: string | null;
};

/** Receta: cantidad de cada insumo (por nombre) por unidad de producto (por nombre). */
export type Recipes = Record<string, Record<string, number>>;

export async function loadIngredients(): Promise<Ingredient[]> {
  const { data, error } = await getSupabase()
    .from("ingredients")
    .select("id, name, unit, pack_size, pack_label, stock_on_hand, stock_counted_at")
    .eq("restaurant_id", DEMO_RESTAURANT_ID)
    .order("name");
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    unit: r.unit,
    packSize: r.pack_size === null ? null : Number(r.pack_size),
    packLabel: r.pack_label,
    stock: Number(r.stock_on_hand),
    stockCountedAt: r.stock_counted_at,
  }));
}

/** También las de los productos fuera de la carta: hacen falta para resumir turnos en los que se vendieron. */
export async function loadRecipes(): Promise<Recipes> {
  const { data, error } = await getSupabase()
    .from("recipe_items")
    .select("quantity, products!inner(name, restaurant_id), ingredients!inner(name)")
    .eq("products.restaurant_id", DEMO_RESTAURANT_ID);
  if (error) throw error;
  const recipes: Recipes = {};
  for (const row of (data ?? []) as unknown as {
    quantity: number;
    products: { name: string };
    ingredients: { name: string };
  }[]) {
    (recipes[row.products.name] ??= {})[row.ingredients.name] = Number(row.quantity);
  }
  return recipes;
}

export async function saveStock(counts: { id: string; quantity: number }[], countedAt = new Date().toISOString()) {
  const supabase = getSupabase();
  // Pocas filas (una por insumo): un update por fila es simple y suficiente.
  for (const c of counts) {
    const { error } = await supabase
      .from("ingredients")
      .update({ stock_on_hand: c.quantity, stock_counted_at: countedAt })
      .eq("id", c.id)
      .eq("restaurant_id", DEMO_RESTAURANT_ID);
    if (error) throw error;
  }
}

/**
 * Guarda el producto, los insumos nuevos y la receta. Son tres tablas y la API
 * de Supabase no tiene transacciones: si falla un paso, se borra lo anterior
 * para no dejar un producto sin receta.
 */
export async function insertProduct(input: NewProduct): Promise<void> {
  const supabase = getSupabase();
  const product = await supabase
    .from("products")
    .insert({ restaurant_id: DEMO_RESTAURANT_ID, name: input.name })
    .select("id")
    .single();
  if (product.error) throw product.error;

  const createdIds: string[] = [];
  try {
    const rows = await recipeRows(product.data.id, input.recipe, createdIds);
    const recipe = await supabase.from("recipe_items").insert(rows);
    if (recipe.error) throw recipe.error;
  } catch (err) {
    await supabase.from("products").delete().eq("id", product.data.id);
    if (createdIds.length > 0) await supabase.from("ingredients").delete().in("id", createdIds);
    throw err;
  }
}

type RecipeRow = { product_id: string; ingredient_id: string; quantity: number };

/** Las filas de la receta. Crea los insumos nuevos y anota sus ids en `createdIds`, para borrarlos si después algo falla. */
async function recipeRows(productId: string, recipe: Recipe, createdIds: string[]): Promise<RecipeRow[]> {
  const rows: RecipeRow[] = [];
  for (const item of recipe) {
    let ingredientId: string;
    if ("ingredientId" in item) ingredientId = item.ingredientId;
    else {
      // Arranca con stock 0 y sin contar, como cualquier insumo sin cargar.
      const created = await getSupabase()
        .from("ingredients")
        .insert({ restaurant_id: DEMO_RESTAURANT_ID, ...item.newIngredient })
        .select("id")
        .single();
      if (created.error) throw created.error;
      ingredientId = created.data.id;
      createdIds.push(ingredientId);
    }
    rows.push({ product_id: productId, ingredient_id: ingredientId, quantity: item.quantity });
  }
  return rows;
}

/** Deja la receta con estas filas: guarda las que van y borra las demás. */
async function replaceRecipe(productId: string, rows: RecipeRow[]): Promise<void> {
  const table = () => getSupabase().from("recipe_items");
  if (rows.length > 0) {
    const saved = await table().upsert(rows, { onConflict: "product_id,ingredient_id" });
    if (saved.error) throw saved.error;
  }
  const kept = rows.map((r) => r.ingredient_id).join(",");
  const others = table().delete().eq("product_id", productId);
  const removed = await (kept ? others.not("ingredient_id", "in", `(${kept})`) : others);
  if (removed.error) throw removed.error;
}

/** Cambia la receta de un producto. Si falla un paso, vuelve a poner la que estaba. */
export async function saveRecipe(productId: string, recipe: Recipe): Promise<void> {
  const supabase = getSupabase();
  const before = await supabase
    .from("recipe_items")
    .select("product_id, ingredient_id, quantity")
    .eq("product_id", productId);
  if (before.error) throw before.error;

  const createdIds: string[] = [];
  try {
    await replaceRecipe(productId, await recipeRows(productId, recipe, createdIds));
  } catch (err) {
    await replaceRecipe(productId, before.data).catch((e) =>
      console.error("[inventory] no se pudo restaurar la receta", productId, e),
    );
    if (createdIds.length > 0) await supabase.from("ingredients").delete().in("id", createdIds);
    throw err;
  }
}
