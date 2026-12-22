import { describe, expect, it } from "vitest";
import { buildShoppingPlan, sumPizzas } from "./shopping";

const recipes = {
  Muzzarella: { Harina: 0.25, "Salsa de tomate": 0.12, Muzzarella: 0.35, Cajas: 1 },
  Fugazzeta: { Harina: 0.25, Muzzarella: 0.4, Cebolla: 0.3, Cajas: 1 },
};
const ingredients = [
  { name: "Harina", unit: "kg" as const, packSize: 25, packLabel: "bolsa de 25 kg", stock: 10 },
  { name: "Muzzarella", unit: "kg" as const, packSize: 3, packLabel: "barra de 3 kg", stock: 40 },
  { name: "Salsa de tomate", unit: "kg" as const, packSize: 3, packLabel: "lata de 3 kg", stock: 0 },
  { name: "Cebolla", unit: "kg" as const, packSize: null, packLabel: null, stock: 1 },
  { name: "Cajas", unit: "unidad" as const, packSize: 100, packLabel: "paquete de 100", stock: 500 },
  { name: "Jamón", unit: "kg" as const, packSize: null, packLabel: null, stock: 2 },
];

describe("buildShoppingPlan", () => {
  const plan = buildShoppingPlan({ Muzzarella: 60, Fugazzeta: 20 }, recipes, ingredients, 0.1);
  const item = (name: string) => [...plan.buy, ...plan.covered].find((i) => i.ingredient === name);

  it("multiplica la demanda por la receta y suma el margen", () => {
    expect(item("Harina")).toMatchObject({ required: 20, withMargin: 22 });
  });

  it("resta el stock y redondea a bolsas enteras", () => {
    // 22 kg − 10 en stock = 12 kg → 1 bolsa de 25 kg
    expect(item("Harina")).toMatchObject({ packs: 1, toBuy: 25 });
    // salsa: 60 × 0,12 × 1,1 = 7,92 kg → 3 latas de 3 kg
    expect(item("Salsa de tomate")).toMatchObject({ packs: 3, toBuy: 9 });
  });

  it("sin unidad de compra redondea hacia arriba a 0,1 kg", () => {
    // cebolla: 20 × 0,3 × 1,1 = 6,6 − 1 = 5,6 kg
    expect(item("Cebolla")).toMatchObject({ toBuy: 5.6, packs: null });
  });

  it("lo que alcanza con el stock no se compra y lo que no se usa no aparece", () => {
    expect(plan.covered.map((i) => i.ingredient)).toEqual(["Muzzarella", "Cajas"]);
    expect(item("Jamón")).toBeUndefined();
  });

  it("calcula la preparación: bollos y salsa", () => {
    expect(plan.prep).toEqual({ doughBalls: 88, sauceKg: 8 });
    expect(plan.totalPizzas).toBe(80);
  });
});

describe("sumPizzas", () => {
  it("suma los sabores de varios turnos", () => {
    expect(sumPizzas([
      { products: [{ product: "Muzzarella", predicted: 10 }] },
      { products: [{ product: "Muzzarella", predicted: 5 }, { product: "Napolitana", predicted: 3 }] },
    ])).toEqual({ Muzzarella: 15, Napolitana: 3 });
  });
});
