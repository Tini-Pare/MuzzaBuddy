import { z } from "zod";

export const MIN_PASSWORD = 8;
/** Supabase guarda el hash con bcrypt, que ignora lo que pase de 72 bytes. */
export const MAX_PASSWORD = 72;

export const PasswordChange = z.object({
  current: z.string().min(1).max(MAX_PASSWORD),
  next: z.string().min(MIN_PASSWORD).max(MAX_PASSWORD),
});
