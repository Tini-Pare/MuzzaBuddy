import { createClient } from "@supabase/supabase-js";
import { getEnv } from "@/lib/env";
import { getSupabase } from "@/lib/supabase";

// Las cuentas viven en Supabase Auth, que guarda las contraseñas con hash.
// Supabase identifica a cada cuenta por email; acá se entra con un usuario, así
// que por dentro "test_admin" es test_admin@muzzabot.local.
const USERNAME = /^[a-z0-9_.-]{3,32}$/;

/** El email interno de un usuario, o null si el nombre no es válido. */
export function usernameToEmail(username: string): string | null {
  const name = username.trim().toLowerCase();
  return USERNAME.test(name) ? `${name}@muzzabot.local` : null;
}

/** El id de la cuenta si el usuario y la contraseña son correctos; si no, null. Lanza si Supabase no responde. */
async function findAccount(username: string, password: string): Promise<string | null> {
  const email = usernameToEmail(username);
  if (!email) return null;
  const env = getEnv();
  // Un cliente aparte: al iniciar sesión, un cliente pasa a consultar como ese
  // usuario, y el compartido (getSupabase) tiene que seguir con la service_role.
  const client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (!error) return data.user.id;
  if (error.code === "invalid_credentials") return null;
  throw error;
}

/** Comprueba usuario y contraseña. Lanza si Supabase no responde. */
export async function checkCredentials(username: string, password: string): Promise<boolean> {
  return (await findAccount(username, password)) !== null;
}

/** Cambia la contraseña si la actual es correcta; si no, devuelve false. Lanza si Supabase no responde. */
export async function changePassword(username: string, current: string, next: string): Promise<boolean> {
  const userId = await findAccount(username, current);
  if (!userId) return false;
  const { error } = await getSupabase().auth.admin.updateUserById(userId, { password: next });
  if (error) throw error;
  return true;
}
