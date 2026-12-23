import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken, SESSION_COOKIE } from "@/lib/session";
import { GET } from "../route";
import { POST } from "./route";

const importStock = vi.fn();
vi.mock("@/lib/data/inventory", () => ({ loadIngredients: async () => [{ name: "Harina" }] }));
vi.mock("@/lib/stock", () => ({ importStock: (...a: unknown[]) => importStock(...a) }));
vi.mock("@/lib/env", () => ({ getEnv: () => ({ SESSION_SECRET: "a".repeat(32) }) }));

const cookie = `${SESSION_COOKIE}=${createSessionToken("test_admin")}`;
const post = (body: unknown, headers: HeadersInit = { cookie }) =>
  POST(new Request("http://localhost", { method: "POST", headers, body: JSON.stringify(body) }));

beforeEach(() => importStock.mockReset().mockResolvedValue({ ok: true }));

describe("/api/stock", () => {
  it("devuelve los insumos solo con sesión", async () => {
    const res = await GET(new Request("http://localhost", { headers: { cookie } }));
    expect(await res.json()).toEqual({ items: [{ name: "Harina" }] });
    expect((await GET(new Request("http://localhost"))).status).toBe(401);
  });
});

describe("/api/stock/import", () => {
  it("pasa el archivo y responde 422 si hay filas con errores", async () => {
    expect((await post({ csv: "x", confirm: true })).status).toBe(200);
    expect(importStock).toHaveBeenCalledExactlyOnceWith("x", true);
    importStock.mockResolvedValueOnce({ ok: false, errors: [] });
    expect((await post({ csv: "x", confirm: false })).status).toBe(422);
  });

  it("sin sesión o sin archivo no hace nada", async () => {
    expect((await post({ csv: "x", confirm: true }, {})).status).toBe(401);
    expect((await post({ csv: "", confirm: true })).status).toBe(400);
    expect(importStock).not.toHaveBeenCalled();
  });
});
