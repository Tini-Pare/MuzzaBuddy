import { beforeEach, describe, expect, it, vi } from "vitest";
import { fromRecipeQuantity, NewProduct, toRecipeQuantity } from "./domain/recipe";
import { createProduct, loadMenu, updateRecipe } from "./products";

const FLOUR = "00000000-0000-4000-8000-0000000000d1";
const products = [
  { id: "p1", name: "Muzzarella", active: true },
  { id: "p2", name: "Jamón y morrones", active: true },
  { id: "p3", name: "Fugazzeta", active: false },
];
const insertProduct = vi.fn();
const saveRecipe = vi.fn();
vi.mock("@/lib/data/sales", () => ({
  loadProducts: async () => products.filter((p) => p.active),
  loadAllProducts: async () => products,
}));
vi.mock("@/lib/data/inventory", () => ({
  loadIngredients: async () => [
    { id: FLOUR, name: "Harina", unit: "kg" },
    { id: "i2", name: "Muzzarella", unit: "kg" },
  ],
  loadRecipes: async () => ({ Muzzarella: { Muzzarella: 0.35, Harina: 0.25 } }),
  saveRecipe: (...a: unknown[]) => saveRecipe(...a),
  insertProduct: (...a: unknown[]) => insertProduct(...a),
}));

const arugula = { newIngredient: { name: "Rúcula", unit: "kg" as const }, quantity: 0.04 };
const flour = { ingredientId: FLOUR, quantity: 0.25 };

beforeEach(() => {
  insertProduct.mockReset();
  saveRecipe.mockReset();
});

describe("createProduct", () => {
  it("guarda un producto con insumos existentes y nuevos", async () => {
    const product = { name: "Rúcula y crudo", recipe: [flour, arugula] };
    expect(await createProduct(product)).toEqual({ ok: true, name: "Rúcula y crudo" });
    expect(insertProduct).toHaveBeenCalledExactlyOnceWith(product);
  });

  it.each([
    ["un nombre que ya se entiende como otro producto", { name: "Muzza", recipe: [flour] }, "Muzzarella"],
    ["un nombre que está fuera de la carta", { name: "Fugazzeta", recipe: [flour] }, "fuera de la carta"],
    ["un insumo que no existe", { name: "Rúcula", recipe: [{ ...flour, ingredientId: "otro" }] }, "ya no existe"],
    [
      "un insumo nuevo que ya estaba con otro nombre",
      { name: "Rúcula", recipe: [{ ...arugula, newIngredient: { name: "muzza", unit: "kg" as const } }] },
      "elegilo de la lista",
    ],
    ["un insumo repetido", { name: "Rúcula", recipe: [arugula, arugula] }, "dos veces"],
    ["250 kg de harina por pizza", { name: "Rúcula", recipe: [{ ...flour, quantity: 25 }] }, "Revisá la unidad"],
  ])("rechaza %s", async (_, product, reason) => {
    expect(await createProduct(product)).toMatchObject({ ok: false, reason: expect.stringContaining(reason) });
    expect(insertProduct).not.toHaveBeenCalled();
  });
});

describe("loadMenu", () => {
  it("junta cada producto con su receta, aunque no tenga", async () => {
    expect((await loadMenu()).products).toEqual([
      {
        id: "p1",
        name: "Muzzarella",
        active: true,
        recipe: [
          { ingredientId: FLOUR, quantity: 0.25 },
          { ingredientId: "i2", quantity: 0.35 },
        ],
      },
      { id: "p2", name: "Jamón y morrones", active: true, recipe: [] },
      { id: "p3", name: "Fugazzeta", active: false, recipe: [] },
    ]);
  });
});

describe("updateRecipe", () => {
  it("guarda la receta completa", async () => {
    expect(await updateRecipe("p1", [flour, arugula])).toEqual({ ok: true, name: "Muzzarella" });
    expect(saveRecipe).toHaveBeenCalledExactlyOnceWith("p1", [flour, arugula]);
  });

  it("revisa lo mismo que al crear un producto, y que el producto exista", async () => {
    expect(await updateRecipe("p1", [flour, flour])).toMatchObject({ ok: false });
    expect(await updateRecipe("p1", [{ ...flour, quantity: 25 }])).toMatchObject({ ok: false });
    expect(await updateRecipe("otro", [flour])).toBeNull();
    expect(await updateRecipe("p3", [flour])).toBeNull();
    expect(saveRecipe).not.toHaveBeenCalled();
  });
});

describe("la receta", () => {
  it("pasa gramos a kilos y rechaza lo que no es una cantidad", () => {
    expect(toRecipeQuantity("250", "kg")).toBe(0.25);
    expect(toRecipeQuantity("12,5", "kg")).toBe(0.013);
    expect(toRecipeQuantity("1", "unidad")).toBe(1);
    for (const bad of ["", "0", "-3", "mucho"]) expect(toRecipeQuantity(bad, "kg")).toBeNull();
  });

  it("muestra lo guardado como se escribe en el formulario", () => {
    expect(fromRecipeQuantity(0.25, "kg")).toBe("250");
    expect(fromRecipeQuantity(1.5, "unidad")).toBe("1,5");
    expect(toRecipeQuantity(fromRecipeQuantity(0.013, "kg"), "kg")).toBe(0.013);
  });

  it("el schema pide nombre y al menos un insumo con cantidad", () => {
    expect(NewProduct.parse({ name: "  Rúcula   y crudo ", recipe: [flour] }).name).toBe("Rúcula y crudo");
    expect(NewProduct.safeParse({ name: "Rúcula", recipe: [] }).success).toBe(false);
    expect(NewProduct.safeParse({ name: " ", recipe: [flour] }).success).toBe(false);
    expect(NewProduct.safeParse({ name: "Rúcula", recipe: [{ ...flour, quantity: 0 }] }).success).toBe(false);
  });
});
