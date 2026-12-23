import { cookies } from "next/headers";
import { z } from "zod";
import { checkCredentials } from "@/lib/auth";
import { clientKey, createRateLimiter } from "@/lib/rateLimit";
import { createSessionToken, SESSION_COOKIE, SESSION_SECONDS, sessionCookieOptions } from "@/lib/session";

// 5 intentos por minuto por cliente, para frenar a quien prueba contraseñas.
const limiter = createRateLimiter(5, 60_000);

const BodySchema = z.object({
  username: z.string().trim().toLowerCase().min(1).max(64),
  password: z.string().min(1).max(72),
});

export async function POST(req: Request) {
  const limit = limiter.check(clientKey(req));
  if (!limit.ok) {
    return Response.json(
      { error: `Demasiados intentos. Esperá ${limit.retryAfterSeconds} segundos y probá de nuevo.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }
  const body = BodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Completá el usuario y la contraseña." }, { status: 400 });

  try {
    const { username, password } = body.data;
    // El mismo mensaje si falla el usuario o la contraseña: no dice qué cuentas existen.
    if (!(await checkCredentials(username, password))) {
      return Response.json({ error: "El usuario o la contraseña no son correctos." }, { status: 401 });
    }
    (await cookies()).set(SESSION_COOKIE, createSessionToken(username), {
      ...sessionCookieOptions,
      maxAge: SESSION_SECONDS,
    });
  } catch (err) {
    console.error("[login] no se pudo iniciar sesión", err);
    return Response.json({ error: "No pude comprobar tu cuenta. Probá de nuevo en un momento." }, { status: 500 });
  }
  return Response.json({ ok: true });
}
