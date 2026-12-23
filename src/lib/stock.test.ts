import { describe, expect, it, vi } from "vitest";
import type { Ingredient } from "@/lib/data/inventory";
import { importStock, resolveStock, updateStock } from "./stock";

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

describe("importStock", () => {
  const csv = "insumo;cantidad;unidad\nHarina;2;bolsas\nMuzzarella;;kg";

  it("muestra el antes y el después, y guarda solo al confirmar", async () => {
    saveStock.mockClear();
    const preview = {
      ok: true,
      counts: [{ name: "Harina", unit: "kg", previous: 40, quantity: 50 }],
      untouched: ["Muzzarella"],
    };
    expect(await importStock(csv, false)).toEqual({ ...preview, saved: false });
    expect(saveStock).not.toHaveBeenCalled();
    expect(await importStock(csv, true)).toEqual({ ...preview, saved: true });
    expect(saveStock).toHaveBeenCalledExactlyOnceWith([{ id: "h", quantity: 50 }]);
  });

  it("con un error en una fila no guarda nada", async () => {
    saveStock.mockClear();
    expect(await importStock(`${csv}\nSushi;1;kg`, true)).toMatchObject({ ok: false, errors: [{ lines: [4] }] });
    expect(saveStock).not.toHaveBeenCalled();
  });
});
