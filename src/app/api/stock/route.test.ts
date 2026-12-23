import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken, SESSION_COOKIE } from "@/lib/session";
import { GET, PUT } from "./route";

const loadIngredients = vi.fn();
const saveStockCounts = vi.fn();
vi.mock("@/lib/data/inventory", () => ({ loadIngredients: () => loadIngredients() }));
vi.mock("@/lib/stock", () => ({ saveStockCounts: (...a: unknown[]) => saveStockCounts(...a) }));
vi.mock("@/lib/env", () => ({ getEnv: () => ({ SESSION_SECRET: "a".repeat(32) }) }));

const cookie = `${SESSION_COOKIE}=${createSessionToken("test_admin")}`;
const count = { id: "00000000-0000-4000-8000-0000000000d1", quantity: 12.5 };
const put = (body: unknown, headers: HeadersInit = { cookie }) =>
  PUT(new Request("http://localhost", { method: "PUT", headers, body: JSON.stringify(body) }));

beforeEach(() => saveStockCounts.mockReset().mockResolvedValue(null));

describe("/api/stock", () => {
  it("devuelve los insumos solo con sesión", async () => {
    loadIngredients.mockResolvedValue([{ name: "Harina" }]);
    expect(await (await GET(new Request("http://localhost", { headers: { cookie } }))).json()).toEqual({
      items: [{ name: "Harina" }],
    });
    expect((await GET(new Request("http://localhost"))).status).toBe(401);
  });

  it("guarda el conteo y avisa si un insumo ya no existe", async () => {
    expect((await put({ counts: [count] })).status).toBe(200);
    expect(saveStockCounts).toHaveBeenCalledExactlyOnceWith([count]);
    saveStockCounts.mockResolvedValueOnce("Uno de los insumos ya no existe.");
    expect((await put({ counts: [count] })).status).toBe(409);
  });

  it("no guarda sin sesión ni cantidades imposibles", async () => {
    expect((await put({ counts: [count] }, {})).status).toBe(401);
    for (const quantity of [-1, 10_001, "12"])
      expect((await put({ counts: [{ ...count, quantity }] })).status).toBe(400);
    expect((await put({ counts: [] })).status).toBe(400);
    expect(saveStockCounts).not.toHaveBeenCalled();
  });
});
