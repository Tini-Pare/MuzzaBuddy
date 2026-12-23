import { createHmac, timingSafeEqual } from "node:crypto";
import { getEnv } from "@/lib/env";

// Sesión sin estado: la cookie lleva el usuario y el vencimiento, firmados con
// SESSION_SECRET. El navegador la puede leer pero no cambiar: si se toca un
// caracter, la firma deja de coincidir.
export const SESSION_COOKIE = "muzzabot_session";
export const SESSION_SECONDS = 7 * 24 * 60 * 60;

export type Session = { username: string };

const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest();

export function createSessionToken(username: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ username, expiresAt: now + SESSION_SECONDS * 1000 })).toString(
    "base64url",
  );
  return `${payload}.${sign(payload, getEnv().SESSION_SECRET).toString("base64url")}`;
}

/** La sesión de una cookie, o null si falta, venció o la firma no coincide. */
export function readSessionToken(token: string | undefined, now = Date.now()): Session | null {
  const [payload, signature] = token?.split(".") ?? [];
  if (!payload || !signature) return null;
  const expected = sign(payload, getEnv().SESSION_SECRET);
  const received = Buffer.from(signature, "base64url");
  // timingSafeEqual tarda lo mismo coincida o no, así no da pistas de la firma.
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;
  // Con la firma verificada, el contenido lo escribió este servidor.
  const { username, expiresAt } = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
    username: string;
    expiresAt: number;
  };
  return expiresAt > now ? { username } : null;
}

export const sessionCookieOptions = {
  httpOnly: true, // JavaScript no la puede leer
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax", // no viaja en los POST que arma otro sitio
  path: "/",
} as const;

function cookieFrom(req: Request, name: string): string | undefined {
  const pair = req.headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((c) => c.startsWith(`${name}=`));
  return pair?.slice(name.length + 1);
}

/** La sesión de un pedido a la API, o null. */
export function readSession(req: Request): Session | null {
  return readSessionToken(cookieFrom(req, SESSION_COOKIE));
}

/**
 * Para la primera línea de cada route handler: devuelve la respuesta 401 si no
 * hay sesión, o null si se puede seguir. El proxy ya frena estos pedidos; esto
 * los frena igual si algún día una ruta queda afuera de él.
 */
export function denyWithoutSession(req: Request): Response | null {
  if (readSession(req)) return null;
  return Response.json({ error: "Tu sesión venció. Volvé a entrar." }, { status: 401 });
}
