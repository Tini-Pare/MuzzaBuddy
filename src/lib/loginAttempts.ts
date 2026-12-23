import { clientKey } from "@/lib/rateLimit";
import { getSupabase } from "@/lib/supabase";

// Límite de intentos de contraseña, guardado en Supabase para que lo compartan
// todas las instancias de Vercel. Los números están en la función SQL
// start_login_attempt (supabase/migrations/20261223190000_login_attempts.sql).

/**
 * Comprueba una contraseña sin pasarse del límite de intentos.
 * `check` devuelve si la contraseña es correcta. Solo cuentan los intentos fallidos.
 * Lanza si la base no responde: sin poder contar, no se prueba la contraseña.
 */
export async function limitAttempts(
  req: Request,
  username: string,
  check: () => Promise<boolean>,
): Promise<{ correct: boolean } | { retryAfterSeconds: number }> {
  const db = getSupabase();
  const { data, error } = await db
    .rpc("start_login_attempt", { p_ip: clientKey(req), p_username: username })
    .single<{ attempt_id: string | null; retry_after_seconds: number | null }>();
  if (error) throw error;
  if (data.attempt_id === null) return { retryAfterSeconds: data.retry_after_seconds ?? 60 };

  let failed = false;
  try {
    const correct = await check();
    failed = !correct;
    return { correct };
  } finally {
    // Si acertó, o si Supabase falló y no se llegó a comprobar, el intento no cuenta.
    if (!failed) {
      const { error } = await db.from("login_attempts").delete().eq("id", data.attempt_id);
      if (error) console.error("[login] no se pudo borrar el intento", error);
    }
  }
}

export function tooManyAttempts(seconds: number): Response {
  const wait = seconds > 60 ? `${Math.ceil(seconds / 60)} minutos` : `${seconds} segundos`;
  return Response.json(
    { error: `Demasiados intentos. Esperá ${wait} y probá de nuevo.` },
    { status: 429, headers: { "Retry-After": String(seconds) } },
  );
}
