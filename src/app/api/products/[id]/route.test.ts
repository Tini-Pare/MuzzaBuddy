import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken, SESSION_COOKIE } from "@/lib/session";
import { PATCH, PUT } from "./route";

const updateRecipe = vi.fn();
vi.mock("@/lib/products", () => ({ updateRecipe: (...a: unknown[]) => updateRecipe(...a) }));
const setProductActive = vi.fn();
vi.mock("@/lib/data/sales", () => ({ setProductActive: (...a: unknown[]) => setProductActive(...a) }));
vi.mock("@/lib/env", () => ({ getEnv: () => ({ SESSION_SECRET: "a".repeat(32) }) }));

const ID = "00000000-0000-4000-8000-0000000000b1";
const recipe = [{ ingredientId: "00000000-0000-4000-8000-0000000000d1", quantity: 0.25 }];
const put = (body: unknown, id = ID, cookie = `${SESSION_COOKIE}=${createSessionToken("test_admin")}`) =>
  PUT(new Request("http://localhost", { method: "PUT", headers: { cookie }, body: JSON.stringify(body) }), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => updateRecipe.mockReset().mockResolvedValue({ ok: true, name: "Muzzarella" }));

describe("PUT /api/products/[id]", () => {
  it("guarda la receta", async () => {
    expect((await put({ recipe })).status).toBe(200);
    expect(updateRecipe).toHaveBeenCalledExactlyOnceWith(ID, recipe);
  });

  it("sin sesión, sin insumos o con un id inválido no guarda", async () => {
    expect((await put({ recipe }, ID, "")).status).toBe(401);
    expect((await put({ recipe: [] })).status).toBe(400);
    expect((await put({ recipe }, "otro")).status).toBe(400);
    expect(updateRecipe).not.toHaveBeenCalled();
  });

  it("responde 404 si el producto ya no existe y 500 si falla la base", async () => {
    updateRecipe.mockResolvedValueOnce(null);
    expect((await put({ recipe })).status).toBe(404);
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    updateRecipe.mockRejectedValueOnce(new Error("base caída"));
    expect((await put({ recipe })).status).toBe(500);
  });
});

describe("PATCH /api/products/[id]", () => {
  const patch = (body: unknown, cookie = `${SESSION_COOKIE}=${createSessionToken("test_admin")}`) =>
    PATCH(new Request("http://localhost", { method: "PATCH", headers: { cookie }, body: JSON.stringify(body) }), {
      params: Promise.resolve({ id: ID }),
    });

  it("saca el producto de la carta y avisa si no existe", async () => {
    setProductActive.mockResolvedValueOnce("Muzzarella").mockResolvedValueOnce(null);
    expect(await (await patch({ active: false })).json()).toEqual({ name: "Muzzarella" });
    expect(setProductActive).toHaveBeenCalledExactlyOnceWith(ID, false);
    expect((await patch({ active: false })).status).toBe(404);
  });

  it("sin sesión o sin decir qué hacer no cambia nada", async () => {
    setProductActive.mockClear();
    expect((await patch({ active: false }, "")).status).toBe(401);
    expect((await patch({})).status).toBe(400);
    expect(setProductActive).not.toHaveBeenCalled();
  });
});
