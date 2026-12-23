import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearHistoryCache, loadHistory } from "./history";

// Cada lectura queda esperando hasta que el test la termina.
const reads: ((result: { data: unknown[] | null; error: Error | null }) => void)[] = [];
vi.mock("@/lib/supabase", () => {
  const query: Record<string, unknown> = {};
  for (const step of ["from", "select", "eq", "order"]) query[step] = () => query;
  query.range = () => new Promise((resolve) => reads.push(resolve));
  return { DEMO_RESTAURANT_ID: "r", getSupabase: () => query };
});

const row = (date: string) => ({
  shift_date: date,
  shift: "noche",
  temperature_c: 20,
  precipitation_mm: 0,
  is_holiday: false,
  is_big_match: false,
  shift_product_sales: [],
});

describe("loadHistory", () => {
  beforeEach(() => {
    clearHistoryCache();
    reads.length = 0;
  });

  it("los pedidos simultáneos comparten una lectura, y después sale de la caché", async () => {
    const both = Promise.all([loadHistory(), loadHistory()]);
    expect(reads).toHaveLength(1);
    reads[0]({ data: [row("2026-12-01")], error: null });
    const [a, b] = await both;
    expect(a).toBe(b);
    expect(await loadHistory()).toBe(a);
    expect(reads).toHaveLength(1);
  });

  it("si se guardan ventas durante la lectura, la siguiente trae las nuevas", async () => {
    const old = loadHistory();
    clearHistoryCache();
    const fresh = loadHistory();
    expect(reads).toHaveLength(2);
    reads[1]({ data: [row("2026-12-02")], error: null });
    reads[0]({ data: [row("2026-12-01")], error: null });
    await Promise.all([old, fresh]);
    expect((await loadHistory())[0].date).toBe("2026-12-02");
  });

  it("si falla no queda guardado: el próximo pedido vuelve a leer", async () => {
    const failing = loadHistory();
    reads[0]({ data: null, error: new Error("sin base") });
    await expect(failing).rejects.toThrow("sin base");
    const retry = loadHistory();
    expect(reads).toHaveLength(2);
    reads[1]({ data: [], error: null });
    expect(await retry).toEqual([]);
  });
});
