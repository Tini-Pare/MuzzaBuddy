import { cookies } from "next/headers";
import { z } from "zod";
import { checkCredentials } from "@/lib/auth";
import { limitAttempts, tooManyAttempts } from "@/lib/loginAttempts";
import { createSessionToken, SESSION_COOKIE, SESSION_SECONDS, sessionCookieOptions } from "@/lib/session";

const BodySchema = z.object({
  username: z.string().trim().toLowerCase().min(1).max(64),
  password: z.string().min(1).max(72),
});

export async function POST(req: Request) {
  const body = BodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Completá el usuario y la contraseña." }, { status: 400 });

  try {
    const { username, password } = body.data;
    const attempt = await limitAttempts(req, username, () => checkCredentials(username, password));
    if ("retryAfterSeconds" in attempt) return tooManyAttempts(attempt.retryAfterSeconds);
    // El mismo mensaje si falla el usuario o la contraseña: no dice qué cuentas existen.
    if (!attempt.correct) {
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
