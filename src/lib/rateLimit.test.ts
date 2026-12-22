import { describe, expect, it } from "vitest";
import { clientKey, createRateLimiter } from "./rateLimit";

describe("createRateLimiter", () => {
  it("deja pasar hasta el límite y después dice cuánto esperar", () => {
    let t = 0;
    const rl = createRateLimiter(2, 60_000, () => t);
    expect(rl.check("a").ok).toBe(true);
    t = 10_000;
    expect(rl.check("a").ok).toBe(true);
    expect(rl.check("a")).toEqual({ ok: false, retryAfterSeconds: 50 });
    expect(rl.check("b").ok).toBe(true); // otro cliente
    t = 60_001;
    expect(rl.check("a").ok).toBe(true); // salió el primero de la ventana
  });

  it("toma la IP del primer x-forwarded-for", () => {
    expect(clientKey(new Request("http://x", { headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.1" } }))).toBe("1.2.3.4");
    expect(clientKey(new Request("http://x"))).toBe("local");
  });
});
