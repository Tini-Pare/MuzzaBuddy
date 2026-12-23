import { beforeEach, describe, expect, it, vi } from "vitest";
import { NewProduct, toRecipeQuantity } from "./domain/recipe";
import { createProduct } from "./products";

const FLOUR = "00000000-0000-4000-8000-0000000000d1";
const insertProduct = vi.fn();
vi.mock("@/lib/data/sales", () => ({
  loadProducts: async () => [
    { id: "p1", name: "Muzzarella" },
    { id: "p2", name: "Jamón y morrones" },
  ],
}));
vi.mock("@/lib/data/inventory", () => ({
  loadIngredients: async () => [
    { id: FLOUR, name: "Harina", unit: "kg" },
    { id: "i2", name: "Muzzarella", unit: "kg" },
  ],
  insertProduct: (...a: unknown[]) => insertProduct(...a),
}));

const arugula = { newIngredient: { name: "Rúcula", unit: "kg" as const }, quantity: 0.04 };
const flour = { ingredientId: FLOUR, quantity: 0.25 };

beforeEach(() => insertProduct.mockReset());

describe("createProduct", () => {
  it("guarda un producto con insumos existentes y nuevos", async () => {
    const product = { name: "Rúcula y crudo", recipe: [flour, arugula] };
    expect(await createProduct(product)).toEqual({ ok: true, name: "Rúcula y crudo" });
    expect(insertProduct).toHaveBeenCalledExactlyOnceWith(product);
  });

  it.each([
    ["un nombre que ya se entiende como otro producto", { name: "Muzza", recipe: [flour] }, "Muzzarella"],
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

describe("la receta", () => {
  it("pasa gramos a kilos y rechaza lo que no es una cantidad", () => {
    expect(toRecipeQuantity("250", "kg")).toBe(0.25);
    expect(toRecipeQuantity("12,5", "kg")).toBe(0.013);
    expect(toRecipeQuantity("1", "unidad")).toBe(1);
    for (const bad of ["", "0", "-3", "mucho"]) expect(toRecipeQuantity(bad, "kg")).toBeNull();
  });

  it("el schema pide nombre y al menos un insumo con cantidad", () => {
    expect(NewProduct.parse({ name: "  Rúcula   y crudo ", recipe: [flour] }).name).toBe("Rúcula y crudo");
    expect(NewProduct.safeParse({ name: "Rúcula", recipe: [] }).success).toBe(false);
    expect(NewProduct.safeParse({ name: " ", recipe: [flour] }).success).toBe(false);
    expect(NewProduct.safeParse({ name: "Rúcula", recipe: [{ ...flour, quantity: 0 }] }).success).toBe(false);
  });
});
