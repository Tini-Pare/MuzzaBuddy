"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import "./forms.css";
import { PasswordField } from "./PasswordField";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: data.get("username"), password: data.get("password") }),
      });
      if (res.ok) {
        router.replace("/");
        return;
      }
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(body?.error ?? "No pude iniciar sesión. Probá de nuevo.");
    } catch {
      setError("No hay conexión. Revisá internet y probá de nuevo.");
    }
    setBusy(false);
  }

  return (
    <form className="fields" onSubmit={onSubmit}>
      <label>
        Usuario
        <input
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={64}
          required
        />
      </label>
      <PasswordField label="Contraseña" name="password" autoComplete="current-password" />
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="save" disabled={busy}>
        {busy ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
