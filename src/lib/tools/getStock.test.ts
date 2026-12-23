import { describe, expect, it, vi } from "vitest";
import { currentStock } from "./getStock";

const load = vi.fn();
vi.mock("@/lib/data/inventory", () => ({ loadIngredients: () => load() }));

const harina = { name: "Harina", unit: "kg", stock: 40, stockCountedAt: "2026-12-23T01:30:00Z" };
const queso = { name: "Muzzarella", unit: "kg", stock: 0, stockCountedAt: null };

describe("currentStock", () => {
  it("devuelve cada insumo con el día del conteo en hora de Buenos Aires", async () => {
    load.mockResolvedValue([harina, queso]);
    expect(await currentStock()).toMatchObject({
      ok: true,
      items: [
        { ingredient: "Harina", quantity: 40, unit: "kg", countedOn: "martes 22/12" },
        { ingredient: "Muzzarella", quantity: 0, unit: "kg", countedOn: null },
      ],
      sources: ["stock del local"],
    });
  });

  it("si preguntan por un insumo devuelve solo ese, aunque lo nombren distinto", async () => {
    load.mockResolvedValue([harina, queso]);
    expect(await currentStock("muzza")).toMatchObject({ ok: true, items: [{ ingredient: "Muzzarella" }] });
    expect(await currentStock("ananá")).toMatchObject({ ok: false, reason: expect.stringContaining("Harina") });
  });

  it("si la base falla o no hay insumos lo dice", async () => {
    load.mockRejectedValueOnce(new Error("sin base"));
    expect(await currentStock()).toEqual({ ok: false, reason: "no pude leer el stock del local" });
    load.mockResolvedValue([]);
    expect(await currentStock()).toEqual({ ok: false, reason: "todavía no hay insumos cargados" });
  });
});
