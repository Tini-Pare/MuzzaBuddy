// Crea una cuenta para entrar a MuzzaBot o, si ya existe, le cambia la contraseña.
//   npm run create-user -- test_admin
// La contraseña se pide por consola: no queda en el código ni en el historial de comandos.
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { createClient } from "@supabase/supabase-js";
import { usernameToEmail } from "../src/lib/auth";
import { MIN_PASSWORD } from "../src/lib/domain/password";

async function askPassword(): Promise<string> {
  process.stdout.write(`Contraseña (mínimo ${MIN_PASSWORD} caracteres, no se ve al escribir): `);
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const rl = createInterface({ input: process.stdin, output: silent, terminal: true });
  const password = await rl.question("");
  rl.close();
  process.stdout.write("\n");
  return password;
}

async function main() {
  const username = process.argv[2] ?? "";
  const email = usernameToEmail(username);
  if (!email)
    throw new Error(
      "Pasá un usuario de 3 a 32 letras, números, puntos o guiones. Ejemplo: npm run create-user -- test_admin",
    );
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY)
    throw new Error("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env o .env.local.");

  const password = await askPassword();
  if (password.length < MIN_PASSWORD)
    throw new Error(`La contraseña tiene que tener al menos ${MIN_PASSWORD} caracteres.`);

  const { admin } = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }).auth;
  // email_confirm: es un email interno que no recibe correo, así que se da por confirmado.
  const created = await admin.createUser({ email, password, email_confirm: true });
  if (!created.error) return console.log(`Listo: ya podés entrar como ${username}.`);
  if (created.error.code !== "email_exists") throw created.error;

  const { data, error } = await admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const user = data.users.find((u) => u.email === email);
  if (!user) throw created.error;
  const updated = await admin.updateUserById(user.id, { password });
  if (updated.error) throw updated.error;
  console.log(`${username} ya existía: le cambié la contraseña.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
