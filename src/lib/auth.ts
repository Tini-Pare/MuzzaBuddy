import { createClient } from "@supabase/supabase-js";
import { getEnv } from "@/lib/env";

// Las cuentas viven en Supabase Auth, que guarda las contraseñas con hash.
// Supabase identifica a cada cuenta por email; acá se entra con un usuario, así
// que por dentro "test_admin" es test_admin@muzzabot.local.
const USERNAME = /^[a-z0-9_.-]{3,32}$/;

/** El email interno de un usuario, o null si el nombre no es válido. */
export function usernameToEmail(username: string): string | null {
  const name = username.trim().toLowerCase();
  return USERNAME.test(name) ? `${name}@muzzabot.local` : null;
}

/** Comprueba usuario y contraseña. Lanza si Supabase no responde. */
export async function checkCredentials(username: string, password: string): Promise<boolean> {
  const email = usernameToEmail(username);
  if (!email) return false;
  const env = getEnv();
  // Un cliente aparte: al iniciar sesión, un cliente pasa a consultar como ese
  // usuario, y el compartido (getSupabase) tiene que seguir con la service_role.
  const client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (!error) return true;
  if (error.code === "invalid_credentials") return false;
  throw error;
}
