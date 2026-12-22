import type { ChatStatus } from "ai";
import { MAX_MESSAGE_CHARS } from "@/lib/chatLimits";

// Lógica de presentación del chat, sin React, para poder testearla.

export type InputCheck = { ok: true; text: string } | { ok: false; reason: "empty" | "too_long"; excess?: number };

export function checkInput(raw: string): InputCheck {
  const text = raw.trim();
  if (text.length === 0) return { ok: false, reason: "empty" };
  if (text.length > MAX_MESSAGE_CHARS) return { ok: false, reason: "too_long", excess: text.length - MAX_MESSAGE_CHARS };
  return { ok: true, text };
}

const nf = new Intl.NumberFormat("es-AR");

// Texto que se muestra al lado del campo. `triedEmpty` es true si el usuario
// intentó mandar un mensaje vacío.
export function inputHint(raw: string, triedEmpty: boolean): { text: string; bad: boolean } {
  const check = checkInput(raw);
  if (!check.ok && check.reason === "too_long") {
    return { text: `Te pasaste por ${nf.format(check.excess ?? 0)} caracteres. El máximo es ${nf.format(MAX_MESSAGE_CHARS)}.`, bad: true };
  }
  if (!check.ok && triedEmpty) return { text: "Escribí un mensaje antes de enviar.", bad: true };
  const len = raw.trim().length;
  if (len > MAX_MESSAGE_CHARS * 0.8) return { text: `${nf.format(len)} de ${nf.format(MAX_MESSAGE_CHARS)} caracteres`, bad: false };
  return { text: "Enter envía. Shift + Enter hace un salto de línea.", bad: false };
}

export function statusLabel(status: ChatStatus): { text: string; state: "ok" | "busy" | "bad" } {
  switch (status) {
    case "submitted":
      return { text: "Pensando", state: "busy" };
    case "streaming":
      return { text: "Escribiendo", state: "busy" };
    case "error":
      return { text: "Algo falló", state: "bad" };
    default:
      return { text: "Listo", state: "ok" };
  }
}

// El error de useChat trae el cuerpo de la respuesta como texto. Si es el JSON
// que devuelve /api/chat ({ error }), mostramos ese mensaje; cualquier otra cosa
// (HTML de una página de error, mensajes en inglés del SDK) se cambia por uno genérico.
export function friendlyError(error: Error | undefined): string {
  const generic = "No pude responder. Tu mensaje sigue acá: probá de nuevo.";
  if (!error?.message) return generic;
  try {
    const body = JSON.parse(error.message) as { error?: unknown };
    if (typeof body.error === "string") return body.error;
  } catch {
    // No era JSON.
  }
  return generic;
}

/**
 * El chat muestra texto plano: saca los ** que el modelo pone para marcar negritas.
 * También un * suelto al final, que es medio ** mientras la respuesta se está escribiendo.
 */
export function stripBold(text: string): string {
  return text.replace(/\*\*|\*$/g, "");
}

export type ResponseMetadata = {
  inputTokens: number | null;
  outputTokens: number | null;
  durationMs: number | null;
  toolRuns: { toolCallId: string; toolName: string; status: string; latencyMs: number }[];
};

/** Lee la metadata que manda el servidor al terminar una respuesta; tolera mensajes viejos sin ella. */
export function readMetadata(metadata: unknown): ResponseMetadata {
  const m = (metadata ?? {}) as Partial<ResponseMetadata>;
  const num = (x: unknown) => (typeof x === "number" ? x : null);
  return {
    inputTokens: num(m.inputTokens),
    outputTokens: num(m.outputTokens),
    durationMs: num(m.durationMs),
    toolRuns: Array.isArray(m.toolRuns) ? m.toolRuns : [],
  };
}

/** Fuentes citadas por las tools de una respuesta, sin repetir. */
export function collectSources(outputs: unknown[]): string[] {
  const all: string[] = [];
  for (const o of outputs) {
    const out = o as { source?: unknown; sources?: unknown } | undefined;
    if (typeof out?.source === "string") all.push(out.source);
    if (Array.isArray(out?.sources)) all.push(...out.sources.filter((s): s is string => typeof s === "string"));
  }
  return [...new Set(all)];
}
