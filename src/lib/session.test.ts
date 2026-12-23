import { describe, expect, it, vi } from "vitest";
import { createSessionToken, denyWithoutSession, readSessionToken, SESSION_COOKIE, SESSION_SECONDS } from "./session";

const secret = vi.hoisted(() => ({ value: "a".repeat(32) }));
vi.mock("@/lib/env", () => ({ getEnv: () => ({ SESSION_SECRET: secret.value }) }));

const NOW = Date.UTC(2026, 11, 23);

describe("la cookie de sesión", () => {
  it("guarda el usuario y vence a los 7 días", () => {
    const token = createSessionToken("test_admin", NOW);
    expect(readSessionToken(token, NOW)).toEqual({ username: "test_admin" });
    expect(readSessionToken(token, NOW + SESSION_SECONDS * 1000 - 1)).not.toBeNull();
    expect(readSessionToken(token, NOW + SESSION_SECONDS * 1000)).toBeNull();
  });

  it("rechaza un contenido cambiado, una firma de otro secreto y lo que no es un token", () => {
    const token = createSessionToken("test_admin", NOW);
    const signature = token.split(".")[1];
    const forged = Buffer.from(JSON.stringify({ username: "otro", expiresAt: NOW * 2 })).toString("base64url");
    expect(readSessionToken(`${forged}.${signature}`, NOW)).toBeNull();
    expect(readSessionToken(`${forged}.`, NOW)).toBeNull();
    for (const bad of [undefined, "", "hola", "a.b", "a.b.c"]) expect(readSessionToken(bad, NOW)).toBeNull();
    secret.value = "b".repeat(32);
    expect(readSessionToken(token, NOW)).toBeNull();
  });
});

describe("denyWithoutSession", () => {
  const request = (cookie?: string) => new Request("http://localhost", { headers: cookie ? { cookie } : {} });

  it("responde 401 sin cookie y deja seguir con una válida", () => {
    expect(denyWithoutSession(request())?.status).toBe(401);
    expect(denyWithoutSession(request(`${SESSION_COOKIE}=x.y`))?.status).toBe(401);
    expect(denyWithoutSession(request(`otra=1; ${SESSION_COOKIE}=${createSessionToken("test_admin")}`))).toBeNull();
  });
});
