import { describe, expect, it, vi } from "vitest";
import type { Ingredient } from "@/lib/data/inventory";
import { resolveStock, saveStockCounts, updateStock } from "./stock";

const ingredients: Ingredient[] = [
  { id: "h", name: "Harina", unit: "kg", packSize: 25, packLabel: "bolsa de 25 kg", stock: 40, stockCountedAt: null },
  { id: "m", name: "Muzzarella", unit: "kg", packSize: 3, packLabel: "barra de 3 kg", stock: 18, stockCountedAt: null },
];
const saveStock = vi.fn();
vi.mock("@/lib/data/inventory", () => ({
  loadIngredients: async () => ingredients,
  saveStock: (...args: unknown[]) => saveStock(...args),
}));

describe("resolveStock", () => {
  it("entiende muzza en kg y media bolsa de harina", () => {
    const { understood, problems } = resolveStock(
      [
        { ingredient: "muzza", quantity: 12, unit: "kg" },
        { ingredient: "harina", quantity: 0.5, unit: "bolsa" },
      ],
      ingredients,
    );
    expect(understood.map((u) => [u.ingredient, u.quantity])).toEqual([
      ["Muzzarella", 12],
      ["Harina", 12.5],
    ]);
    expect(problems).toEqual([]);
  });

  it("lo que no reconoce queda aparte con el motivo", () => {
    const { understood, problems } = resolveStock([{ ingredient: "anchoas", quantity: 1, unit: "kg" }], ingredients);
    expect(understood).toEqual([]);
    expect(problems[0].reason).toContain("anchoas");
  });
});

describe("updateStock", () => {
  it("sin confirmar no guarda", async () => {
    const result = await updateStock([{ ingredient: "muzza", quantity: 12, unit: "kg" }], false);
    expect(result).toMatchObject({ ok: true, saved: false });
    expect(saveStock).not.toHaveBeenCalled();
  });

  it("confirmado guarda solo lo reconocido", async () => {
    const result = await updateStock(
      [
        { ingredient: "muzza", quantity: 12, unit: "kg" },
        { ingredient: "anchoas", quantity: 1, unit: "kg" },
      ],
      true,
    );
    expect(result).toMatchObject({ ok: true, saved: true, notRecognized: [{ input: "1 kg de anchoas" }] });
    expect(saveStock).toHaveBeenCalledWith([{ id: "m", quantity: 12 }]);
  });
});

describe("saveStockCounts", () => {
  it("guarda el conteo, pero nada si un insumo no existe", async () => {
    saveStock.mockClear();
    expect(await saveStockCounts([{ id: "h", quantity: 0 }])).toBeNull();
    expect(saveStock).toHaveBeenCalledExactlyOnceWith([{ id: "h", quantity: 0 }]);
    expect(
      await saveStockCounts([
        { id: "h", quantity: 5 },
        { id: "otro", quantity: 5 },
      ]),
    ).toContain("ya no existe");
    expect(saveStock).toHaveBeenCalledOnce();
  });
});
