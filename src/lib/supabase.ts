import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getEnv } from "@/lib/env";

import { DEMO_RESTAURANT } from "@/lib/restaurant";

export const DEMO_RESTAURANT_ID = DEMO_RESTAURANT.id;

let client: SupabaseClient | undefined;

// Solo para el servidor: la service_role saltea RLS. Nunca se importa desde
// un componente "use client".
export function getSupabase(): SupabaseClient {
  if (client) return client;
  const env = getEnv();
  client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  return client;
}
