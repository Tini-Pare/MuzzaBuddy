import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken, SESSION_COOKIE } from "@/lib/session";
import { POST } from "./route";

const changePassword = vi.fn();
vi.mock("@/lib/auth", () => ({ changePassword: (...a: unknown[]) => changePassword(...a) }));
vi.mock("@/lib/env", () => ({ getEnv: () => ({ SESSION_SECRET: "a".repeat(32) }) }));

let client = 0;
const change = (body: unknown, cookie = `${SESSION_COOKIE}=${createSessionToken("test_admin")}`) =>
  POST(
    new Request("http://localhost", {
      method: "POST",
      headers: { cookie, "x-forwarded-for": `10.0.1.${client}` },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  client++;
  changePassword.mockReset().mockResolvedValue(true);
});

describe("POST /api/password", () => {
  it("cambia la de la sesión, aunque el pedido nombre a otro usuario", async () => {
    expect((await change({ username: "otra", current: "vieja", next: "nueva-clave" })).status).toBe(200);
    expect(changePassword).toHaveBeenCalledWith("test_admin", "vieja", "nueva-clave");
  });

  it("sin sesión, o con una nueva muy corta, no intenta cambiarla", async () => {
    expect((await change({ current: "vieja", next: "nueva-clave" }, "")).status).toBe(401);
    expect((await change({ current: "vieja", next: "corta" })).status).toBe(400);
    expect(changePassword).not.toHaveBeenCalled();
  });

  it("si la actual no es correcta responde 403 y al sexto intento frena", async () => {
    changePassword.mockResolvedValue(false);
    for (let i = 0; i < 5; i++) expect((await change({ current: "no", next: "nueva-clave" })).status).toBe(403);
    expect((await change({ current: "no", next: "nueva-clave" })).status).toBe(429);
    expect(changePassword).toHaveBeenCalledTimes(5);
  });
});
