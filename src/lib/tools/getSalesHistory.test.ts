import { beforeEach, describe, expect, it, vi } from "vitest";
import { NO_CONDITIONS } from "@/lib/domain/demand";
import { salesHistory } from "./getSalesHistory";

const loadHistory = vi.fn();
vi.mock("@/lib/data/history", () => ({ loadHistory: () => loadHistory() }));

beforeEach(() => {
  loadHistory.mockReset().mockResolvedValue([
    { date: "2026-12-18", shift: "noche", conditions: NO_CONDITIONS, sales: { Napolitana: 30, Muzzarella: 20 } }, // viernes
    { date: "2026-12-20", shift: "noche", conditions: NO_CONDITIONS, sales: { Muzzarella: 40 } }, // domingo
  ]);
});

describe("salesHistory", () => {
  it("sin filtros usa todo el historial y cita la fuente", async () => {
    const result = await salesHistory({});
    expect(result).toMatchObject({ ok: true, totalPizzas: 90, source: "historial de ventas del local" });
    if (result.ok) expect(result.products[0].product).toBe("Muzzarella");
  });

  it("traduce el nombre del día", async () => {
    expect(await salesHistory({ day: "viernes" })).toMatchObject({ ok: true, dayName: "viernes", totalPizzas: 50 });
    expect(await salesHistory({ day: "domingo" })).toMatchObject({ ok: true, dayName: "domingo", totalPizzas: 40 });
  });

  it("agrupa por día o por mes solo si se pide", async () => {
    expect(await salesHistory({ groupBy: "dia" })).toMatchObject({ groupBy: "dia", best: { label: "viernes" } });
    expect(await salesHistory({ groupBy: "mes" })).toMatchObject({
      groupBy: "mes",
      best: { label: "diciembre", units: 90 },
    });
    expect(await salesHistory({ groupBy: "sabor" })).not.toHaveProperty("groups");
  });

  it("explica por qué no hay datos", async () => {
    expect(await salesHistory({ from: "2027-01-01" })).toEqual({
      ok: false,
      reason: "no hay ventas cargadas con esos filtros",
    });
    expect(await salesHistory({ from: "2026-12-20", to: "2026-12-01" })).toMatchObject({
      ok: false,
      reason: expect.stringContaining("posterior"),
    });
    loadHistory.mockRejectedValue(new Error("sin conexión"));
    expect(await salesHistory({})).toEqual({ ok: false, reason: "no pude leer el historial de ventas de la base" });
  });
});
