import { changePassword } from "@/lib/auth";
import { MIN_PASSWORD, PasswordChange } from "@/lib/domain/password";
import { clientKey, createRateLimiter } from "@/lib/rateLimit";
import { readSession } from "@/lib/session";

// Igual que en el login: con una sesión abierta ajena no se puede adivinar la contraseña actual.
const limiter = createRateLimiter(5, 60_000);

/** Cambia la contraseña de la cuenta que inició sesión. */
export async function POST(req: Request) {
  const session = readSession(req);
  if (!session) return Response.json({ error: "Tu sesión venció. Volvé a entrar." }, { status: 401 });
  const limit = limiter.check(clientKey(req));
  if (!limit.ok) {
    return Response.json(
      { error: `Demasiados intentos. Esperá ${limit.retryAfterSeconds} segundos y probá de nuevo.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }
  const body = PasswordChange.safeParse(await req.json().catch(() => null));
  if (!body.success)
    return Response.json(
      { error: `La contraseña nueva tiene que tener al menos ${MIN_PASSWORD} caracteres.` },
      { status: 400 },
    );

  try {
    // El usuario sale de la cookie firmada, no del pedido: nadie puede cambiar la de otro.
    const changed = await changePassword(session.username, body.data.current, body.data.next);
    // 403 y no 401: la sesión sigue siendo válida.
    if (!changed) return Response.json({ error: "La contraseña actual no es correcta." }, { status: 403 });
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[password] no se pudo cambiar", err);
    return Response.json({ error: "No pude cambiar la contraseña. Probá de nuevo en un momento." }, { status: 500 });
  }
}
