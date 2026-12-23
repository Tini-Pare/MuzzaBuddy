import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../route";
import { POST } from "./route";

const importStock = vi.fn();
vi.mock("@/lib/data/inventory", () => ({ loadIngredients: async () => [{ name: "Harina" }] }));
vi.mock("@/lib/stock", () => ({ importStock: (...a: unknown[]) => importStock(...a) }));

const post = (body: unknown) => POST(new Request("http://localhost", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => importStock.mockReset().mockResolvedValue({ ok: true }));

describe("/api/stock", () => {
  it("devuelve los insumos", async () => {
    const res = await GET();
    expect(await res.json()).toEqual({ items: [{ name: "Harina" }] });
  });
});

describe("/api/stock/import", () => {
  it("pasa el archivo y responde 422 si hay filas con errores", async () => {
    expect((await post({ csv: "x", confirm: true })).status).toBe(200);
    expect(importStock).toHaveBeenCalledExactlyOnceWith("x", true);
    importStock.mockResolvedValueOnce({ ok: false, errors: [] });
    expect((await post({ csv: "x", confirm: false })).status).toBe(422);
  });

  it("sin archivo no hace nada", async () => {
    expect((await post({ csv: "", confirm: true })).status).toBe(400);
    expect(importStock).not.toHaveBeenCalled();
  });
});
