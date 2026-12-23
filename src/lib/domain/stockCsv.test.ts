import { describe, expect, it } from "vitest";
import { parseStockCsv, stockTemplate } from "./stockCsv";

const ITEMS = [
  { id: "h", name: "Harina", unit: "kg" as const, packSize: 25, packLabel: "bolsa de 25 kg" },
  { id: "m", name: "Muzzarella", unit: "kg" as const, packSize: 3, packLabel: "barra de 3 kg" },
  { id: "c", name: "Cajas", unit: "unidad" as const, packSize: null, packLabel: null },
];
const parse = (...rows: string[]) => parseStockCsv(["insumo;cantidad;unidad", ...rows].join("\n"), ITEMS);

describe("parseStockCsv", () => {
  it("lee la planilla completada y saltea lo que no se contó", () => {
    const filled = stockTemplate(ITEMS).replace("Harina;;", "Harina;12,5;").replace("Cajas;;", "Cajas;1.500;");
    expect(parseStockCsv(filled, ITEMS)).toEqual({
      counts: [
        { id: "h", quantity: 12.5 },
        { id: "c", quantity: 1500 },
      ],
      errors: [],
    });
  });

  it("entiende bolsas, gramos, otros nombres y el cero", () => {
    expect(parse("harina;2;bolsas", "muzza;500;g", "cajas;0;unidad").counts).toEqual([
      { id: "h", quantity: 50 },
      { id: "m", quantity: 0.5 },
      { id: "c", quantity: 0 },
    ]);
  });

  it("lee los decimales entre comillas que exporta Google Sheets", () => {
    expect(parseStockCsv('insumo,cantidad,unidad\nHarina,"12,5",kg', ITEMS).counts).toEqual([
      { id: "h", quantity: 12.5 },
    ]);
  });

  it("dice qué fila corregir", () => {
    const { errors } = parse("Sushi;1;kg", "Harina;mucha;kg", "Harina;1;", "Harina;1;litros", "Harina;20000;kg");
    expect(errors.map((e) => e.lines)).toEqual([[2], [3], [4], [5], [6]]);
    expect(parse("Harina;1;kg", "harina;2;kg").errors).toEqual([{ message: "Harina está repetido", lines: [3] }]);
  });

  it("avisa si no hay cantidades o falta una columna", () => {
    expect(parseStockCsv(stockTemplate(ITEMS), ITEMS).errors[0].message).toContain("no tiene cantidades");
    expect(parseStockCsv("insumo;cantidad\nHarina;1", ITEMS).errors[0].message).toContain("unidad");
  });
});
