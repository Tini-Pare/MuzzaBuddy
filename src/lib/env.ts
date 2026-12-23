import { z } from "zod";

const EnvSchema = z.object({
  OPENAI_API_KEY: z.string().min(1),
  OPENAI_MODEL: z.string().min(1).default("gpt-5.4-mini"),
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  // Firma la cookie de sesión: con menos de 32 caracteres sería más fácil de adivinar.
  SESSION_SECRET: z.string().min(32),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;

// Se valida la primera vez que se usa: si falta una variable,
// el error dice cuál en vez de fallar a mitad de una request.
export function getEnv(): Env {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(
      `Faltan o son inválidas estas variables de entorno: ${missing}. Revisá .env.local (ver .env.example).`,
    );
  }
  cached = parsed.data;
  return cached;
}
