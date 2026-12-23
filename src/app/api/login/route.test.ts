import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const checkCredentials = vi.fn();
const setCookie = vi.fn();
const limit = vi.fn();
vi.mock("@/lib/loginAttempts", async (original) => ({
  ...(await original<typeof import("@/lib/loginAttempts")>()),
  limitAttempts: (...a: unknown[]) => limit(...a),
}));
vi.mock("@/lib/auth", () => ({ checkCredentials: (...a: unknown[]) => checkCredentials(...a) }));
vi.mock("@/lib/env", () => ({ getEnv: () => ({ SESSION_SECRET: "a".repeat(32) }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: (...a: unknown[]) => setCookie(...a) }) }));

const login = (body: unknown) => POST(new Request("http://localhost", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  // Por defecto hay lugar: corre la comprobación. El límite se prueba en loginAttempts.test.ts.
  limit.mockReset().mockImplementation(async (_req, _user, check) => ({ correct: await check() }));
  checkCredentials.mockReset().mockResolvedValue(true);
  setCookie.mockReset();
});

describe("POST /api/login", () => {
  it("con datos correctos deja una cookie que JavaScript no puede leer", async () => {
    expect((await login({ username: " Test_Admin ", password: "correcta" })).status).toBe(200);
    expect(checkCredentials).toHaveBeenCalledWith("test_admin", "correcta");
    expect(setCookie).toHaveBeenCalledWith(
      "muzzabot_session",
      expect.any(String),
      expect.objectContaining({ httpOnly: true, sameSite: "lax" }),
    );
  });

  it("con datos incorrectos o incompletos no crea la sesión", async () => {
    checkCredentials.mockResolvedValue(false);
    expect((await login({ username: "test_admin", password: "no" })).status).toBe(401);
    expect((await login({ username: "test_admin" })).status).toBe(400);
    expect(setCookie).not.toHaveBeenCalled();
  });

  it("pasado el límite responde 429 y no crea la sesión", async () => {
    limit.mockResolvedValue({ retryAfterSeconds: 600 });
    expect((await login({ username: "test_admin", password: "correcta" })).status).toBe(429);
    expect(limit).toHaveBeenCalledWith(expect.any(Request), "test_admin", expect.any(Function));
    expect(setCookie).not.toHaveBeenCalled();
  });

  it("si Supabase falla responde 500 sin el detalle", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    checkCredentials.mockRejectedValue(new Error("connection refused"));
    const res = await login({ username: "test_admin", password: "x" });
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("refused");
    log.mockRestore();
  });
});
