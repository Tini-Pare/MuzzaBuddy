import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const checkCredentials = vi.fn();
const setCookie = vi.fn();
vi.mock("@/lib/auth", () => ({ checkCredentials: (...a: unknown[]) => checkCredentials(...a) }));
vi.mock("@/lib/env", () => ({ getEnv: () => ({ SESSION_SECRET: "a".repeat(32) }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: (...a: unknown[]) => setCookie(...a) }) }));

let client = 0;
const login = (body: unknown, ip = `10.0.0.${client}`) =>
  POST(
    new Request("http://localhost", { method: "POST", headers: { "x-forwarded-for": ip }, body: JSON.stringify(body) }),
  );

beforeEach(() => {
  client++; // cada test es otro cliente para el límite de intentos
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

  it("frena al sexto intento en un minuto", async () => {
    checkCredentials.mockResolvedValue(false);
    for (let i = 0; i < 5; i++) await login({ username: "test_admin", password: "no" });
    const res = await login({ username: "test_admin", password: "no" });
    expect(res.status).toBe(429);
    expect(checkCredentials).toHaveBeenCalledTimes(5);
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
