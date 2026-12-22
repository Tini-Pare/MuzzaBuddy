// Límite de pedidos por cliente con ventana deslizante, en memoria.
// En Vercel cada instancia lleva su cuenta: frena abusos de un mismo cliente
// pero no es un límite global. Para eso haría falta Redis o similar.

export function createRateLimiter(limit: number, windowMs: number, now = () => Date.now()) {
  const hits = new Map<string, number[]>();
  return {
    /** Devuelve si se permite el pedido y, si no, cuántos segundos esperar. */
    check(key: string): { ok: true } | { ok: false; retryAfterSeconds: number } {
      const t = now();
      const recent = (hits.get(key) ?? []).filter((h) => h > t - windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return { ok: false, retryAfterSeconds: Math.ceil((recent[0] + windowMs - t) / 1000) };
      }
      recent.push(t);
      hits.set(key, recent);
      return { ok: true };
    },
  };
}

export function clientKey(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
}
