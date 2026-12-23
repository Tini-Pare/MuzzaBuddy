import { describe, expect, it } from "vitest";
import { INGREDIENT_ALIASES, matchName, PRODUCT_ALIASES } from "./names";
import { formatAmount, parseAmount, toBaseUnit } from "./units";

const harina = { unit: "kg" as const, packSize: 25, packLabel: "bolsa de 25 kg" };
const jamon = { unit: "kg" as const, packSize: null, packLabel: null };
const cajas = { unit: "unidad" as const, packSize: 100, packLabel: "paquete de 100" };

describe("toBaseUnit", () => {
  it("media bolsa de harina son 12,5 kg", () => {
    expect(toBaseUnit(0.5, "bolsa", harina)).toEqual({ ok: true, quantity: 12.5 });
  });
  it("convierte gramos y respeta kilos", () => {
    expect(toBaseUnit(800, "gramos", jamon)).toEqual({ ok: true, quantity: 0.8 });
    expect(toBaseUnit(12, "Kilos", jamon)).toEqual({ ok: true, quantity: 12 });
  });
  it("paquetes y unidades de cajas", () => {
    expect(toBaseUnit(2, "paquetes", cajas)).toEqual({ ok: true, quantity: 200 });
    expect(toBaseUnit(35, "unidades", cajas)).toEqual({ ok: true, quantity: 35 });
  });
  it("rechaza unidades que no corresponden", () => {
    expect(toBaseUnit(1, "bolsa", jamon).ok).toBe(false);
    expect(toBaseUnit(3, "litros", jamon).ok).toBe(false);
    expect(toBaseUnit(-1, "kg", jamon).ok).toBe(false);
  });
});

describe("matchName", () => {
  const products = Object.keys(PRODUCT_ALIASES);
  const ingredients = Object.keys(INGREDIENT_ALIASES);
  it("reconoce productos por apodo y en plural", () => {
    expect(matchName("muzzas", products, PRODUCT_ALIASES)).toBe("Muzzarella");
    expect(matchName("napo", products, PRODUCT_ALIASES)).toBe("Napolitana");
    expect(matchName("Fugazzetas", products, PRODUCT_ALIASES)).toBe("Fugazzeta");
    expect(matchName("4 quesos", products, PRODUCT_ALIASES)).toBe("Cuatro quesos");
  });
  it("reconoce insumos con tildes o sin ellas", () => {
    expect(matchName("morrones", ingredients, INGREDIENT_ALIASES)).toBe("Morrón");
    expect(matchName("salsa", ingredients, INGREDIENT_ALIASES)).toBe("Salsa de tomate");
    expect(matchName("jamón", ingredients, INGREDIENT_ALIASES)).toBe("Jamón");
  });
  it("devuelve null si no reconoce", () => {
    expect(matchName("anchoas", ingredients, INGREDIENT_ALIASES)).toBeNull();
    expect(matchName("", products, PRODUCT_ALIASES)).toBeNull();
  });
});

describe("parseAmount", () => {
  it.each([
    ["1.000", 1000],
    ["1.250,5", 1250.5],
    ["12,5", 12.5],
    ["12.5", 12.5],
    ["0.250", 0.25],
    [" 300 ", 300],
  ])("lee %s", (text, value) => expect(parseAmount(text)).toBe(value));

  it("rechaza lo que no es un número", () => {
    for (const bad of ["", "-3", "mucho", "1,2,3", "1e3"]) expect(parseAmount(bad)).toBeNull();
  });

  it("formatAmount escribe con coma", () => expect(formatAmount(12.5)).toBe("12,5"));
});
