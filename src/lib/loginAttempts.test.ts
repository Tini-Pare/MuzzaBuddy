import { beforeEach, describe, expect, it, vi } from "vitest";
import { limitAttempts, tooManyAttempts } from "./loginAttempts";

const start = vi.fn();
const remove = vi.fn();
vi.mock("@/lib/supabase", () => ({
  getSupabase: () => ({
    rpc: (...a: unknown[]) => ({ single: () => start(...a) }),
    from: () => ({ delete: () => ({ eq: remove }) }),
  }),
}));

const req = new Request("http://localhost", { headers: { "x-forwarded-for": "1.2.3.4" } });

beforeEach(() => {
  start.mockReset().mockResolvedValue({ data: { attempt_id: "a1", retry_after_seconds: null }, error: null });
  remove.mockReset().mockResolvedValue({ error: null });
});

describe("limitAttempts", () => {
  it("un intento fallido queda anotado con la IP y la cuenta", async () => {
    expect(await limitAttempts(req, "test_admin", async () => false)).toEqual({ correct: false });
    expect(start).toHaveBeenCalledWith("start_login_attempt", { p_ip: "1.2.3.4", p_username: "test_admin" });
    expect(remove).not.toHaveBeenCalled();
  });

  it("si la contraseña es correcta, el intento no cuenta", async () => {
    expect(await limitAttempts(req, "test_admin", async () => true)).toEqual({ correct: true });
    expect(remove).toHaveBeenCalledWith("id", "a1");
  });

  it("si no se pudo comprobar, tampoco cuenta y el error sigue", async () => {
    const check = () => Promise.reject(new Error("sin conexión"));
    await expect(limitAttempts(req, "test_admin", check)).rejects.toThrow("sin conexión");
    expect(remove).toHaveBeenCalledWith("id", "a1");
  });

  it("pasado el límite, o si no se puede contar, no prueba la contraseña", async () => {
    const check = vi.fn();
    start.mockResolvedValue({ data: { attempt_id: null, retry_after_seconds: 540 }, error: null });
    expect(await limitAttempts(req, "test_admin", check)).toEqual({ retryAfterSeconds: 540 });
    start.mockResolvedValue({ data: null, error: new Error("base caída") });
    await expect(limitAttempts(req, "test_admin", check)).rejects.toThrow("base caída");
    expect(check).not.toHaveBeenCalled();
  });
});

describe("tooManyAttempts", () => {
  it("dice la espera en minutos o segundos", async () => {
    const res = tooManyAttempts(541);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("541");
    expect((await res.json()).error).toContain("10 minutos");
    expect((await tooManyAttempts(40).json()).error).toContain("40 segundos");
  });
});
