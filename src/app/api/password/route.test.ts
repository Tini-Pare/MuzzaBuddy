import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken, SESSION_COOKIE } from "@/lib/session";
import { POST } from "./route";

const changePassword = vi.fn();
const limit = vi.fn();
vi.mock("@/lib/loginAttempts", async (original) => ({
  ...(await original<typeof import("@/lib/loginAttempts")>()),
  limitAttempts: (...a: unknown[]) => limit(...a),
}));
vi.mock("@/lib/auth", () => ({ changePassword: (...a: unknown[]) => changePassword(...a) }));
vi.mock("@/lib/env", () => ({ getEnv: () => ({ SESSION_SECRET: "a".repeat(32) }) }));

const change = (body: unknown, cookie = `${SESSION_COOKIE}=${createSessionToken("test_admin")}`) =>
  POST(
    new Request("http://localhost", {
      method: "POST",
      headers: { cookie },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  // Por defecto hay lugar: corre la comprobación. El límite se prueba en loginAttempts.test.ts.
  limit.mockReset().mockImplementation(async (_req, _user, check) => ({ correct: await check() }));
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

  it("si la actual no es correcta responde 403 y pasado el límite, 429", async () => {
    changePassword.mockResolvedValue(false);
    expect((await change({ current: "no", next: "nueva-clave" })).status).toBe(403);
    limit.mockResolvedValue({ retryAfterSeconds: 600 });
    expect((await change({ current: "no", next: "nueva-clave" })).status).toBe(429);
    expect(limit).toHaveBeenLastCalledWith(expect.any(Request), "test_admin", expect.any(Function));
  });
});
