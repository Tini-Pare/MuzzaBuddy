import { describe, expect, it, vi } from "vitest";
import { shoppingList } from "./shoppingList";

const forecast = (shift: string, muzza: number) => ({
  ok: true, shift, totalPizzas: muzza, products: [{ product: "Muzzarella", predicted: muzza }],
  conditions: {}, warnings: ["Sin clima: x."], notes: [], sources: ["https://api.open-meteo.com/v1/forecast"],
});
vi.mock("@/lib/forecast", () => ({
  forecastShift: async (_date: string, shift: string) => forecast(shift, shift === "noche" ? 40 : 20),
}));
vi.mock("@/lib/data/inventory", () => ({
  loadIngredients: async () => [{ id: "h", name: "Harina", unit: "kg", packSize: 25, packLabel: "bolsa de 25 kg", stock: 0, stockCountedAt: null }],
  loadRecipes: async () => ({ Muzzarella: { Harina: 0.25 } }),
}));
const save = vi.fn();
vi.mock("@/lib/data/shoppingStore", () => ({ saveShoppingList: (...a: unknown[]) => save(...a) }));

describe("shoppingList", () => {
  it("suma los dos turnos, arma la lista y la guarda", async () => {
    save.mockResolvedValue("lista-1");
    const result = await shoppingList("2026-12-25", ["mediodia", "noche"], 0.1, "conv");
    expect(result).toMatchObject({
      ok: true, listId: "lista-1", totalPizzas: 60, pizzasByFlavor: { Muzzarella: 60 },
      buy: [{ ingredient: "Harina", withMargin: 16.5, packs: 1 }],
    });
    if (!result.ok) return;
    expect(result.warnings).toContain("Sin clima: x.");
    expect(result.warnings.at(-1)).toContain("Nadie cargó el stock");
    expect(save.mock.calls[0][0]).toMatchObject({ conversationId: "conv", shifts: ["mediodia", "noche"], ingredientIds: { Harina: "h" } });
  });

  it("si no puede guardar, igual devuelve la lista y avisa", async () => {
    save.mockRejectedValue(new Error("db"));
    const result = await shoppingList("2026-12-25", ["noche"]);
    expect(result).toMatchObject({ ok: true, listId: null });
    if (result.ok) expect(result.warnings.join(" ")).toContain("No pude guardar la lista");
  });
});
