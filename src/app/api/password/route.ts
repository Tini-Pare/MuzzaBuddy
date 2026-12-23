import { changePassword } from "@/lib/auth";
import { MIN_PASSWORD, PasswordChange } from "@/lib/domain/password";
import { limitAttempts, tooManyAttempts } from "@/lib/loginAttempts";
import { readSession } from "@/lib/session";

/** Cambia la contraseña de la cuenta que inició sesión. */
export async function POST(req: Request) {
  const session = readSession(req);
  if (!session) return Response.json({ error: "Tu sesión venció. Volvé a entrar." }, { status: 401 });
  const body = PasswordChange.safeParse(await req.json().catch(() => null));
  if (!body.success)
    return Response.json(
      { error: `La contraseña nueva tiene que tener al menos ${MIN_PASSWORD} caracteres.` },
      { status: 400 },
    );

  try {
    const { current, next } = body.data;
    // El usuario sale de la cookie firmada, no del pedido: nadie puede cambiar la de otro.
    // El límite es el mismo del login: con una sesión ajena abierta no se puede adivinar la actual.
    const attempt = await limitAttempts(req, session.username, () => changePassword(session.username, current, next));
    if ("retryAfterSeconds" in attempt) return tooManyAttempts(attempt.retryAfterSeconds);
    // 403 y no 401: la sesión sigue siendo válida.
    if (!attempt.correct) return Response.json({ error: "La contraseña actual no es correcta." }, { status: 403 });
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[password] no se pudo cambiar", err);
    return Response.json({ error: "No pude cambiar la contraseña. Probá de nuevo en un momento." }, { status: 500 });
  }
}
