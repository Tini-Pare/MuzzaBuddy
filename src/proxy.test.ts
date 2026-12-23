import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { createSessionToken, SESSION_COOKIE } from "@/lib/session";
import { proxy } from "./proxy";

const env = vi.hoisted(() => ({ broken: false }));
vi.mock("@/lib/env", () => ({
  getEnv: () => {
    if (env.broken) throw new Error("falta SESSION_SECRET");
    return { SESSION_SECRET: "a".repeat(32) };
  },
}));

const visit = (path: string, token?: string) =>
  proxy(new NextRequest(`http://localhost${path}`, { headers: token ? { cookie: `${SESSION_COOKIE}=${token}` } : {} }));

describe("proxy", () => {
  it("sin sesión manda las pantallas al login y responde 401 en la API", () => {
    const page = visit("/?c=1");
    expect(page.status).toBe(307);
    expect(page.headers.get("location")).toBe("http://localhost/login");
    expect(visit("/administrador").headers.get("location")).toBe("http://localhost/login");
    for (const path of [
      "/api/chat",
      "/api/feedback",
      "/api/conversations/1",
      "/api/products",
      "/api/sales/import",
      "/api/restaurant",
      "/api/places",
      "/api/password",
    ]) {
      expect(visit(path).status).toBe(401);
    }
  });

  it("deja pasar el login y todo lo demás con sesión", () => {
    const passes = (res: Response) => res.headers.get("x-middleware-next") === "1";
    expect(passes(visit("/login"))).toBe(true);
    expect(passes(visit("/api/login"))).toBe(true);
    expect(passes(visit("/opengraph-image.png?abc"))).toBe(true);
    expect(passes(visit("/", createSessionToken("test_admin")))).toBe(true);
    expect(passes(visit("/api/chat", createSessionToken("test_admin")))).toBe(true);
  });

  it("si falta configurar el secreto no deja entrar a nadie", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    env.broken = true;
    expect(visit("/api/chat", "a.b").status).toBe(401);
    log.mockRestore();
  });
});
