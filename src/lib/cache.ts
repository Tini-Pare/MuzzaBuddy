// Caché en memoria con vencimiento. En Vercel cada instancia tiene la suya y se
// pierde al reiniciar: alcanza para no pegarle a una API pública en cada
// mensaje, no para compartir datos entre usuarios.
type Entry<T> = { value: T; expiresAt: number };

export function createCache<T>(ttlMs: number, now = () => Date.now()) {
  const entries = new Map<string, Entry<T>>();
  return {
    get(key: string): T | undefined {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt <= now()) {
        entries.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key: string, value: T) {
      entries.set(key, { value, expiresAt: now() + ttlMs });
    },
    clear() {
      entries.clear();
    },
  };
}
