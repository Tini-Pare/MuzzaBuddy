import type { ChatStatus } from "ai";
import { MAX_MESSAGE_CHARS } from "@/lib/chatLimits";
import { dayLabel, type Shift } from "@/lib/domain/dates";

// Lógica de presentación del chat, sin React, para poder testearla.

/**
 * Las preguntas de la pantalla de inicio. La del cierre nombra el último turno con ventas: si preguntara
 * siempre por "anoche", un día sin cargar las ventas respondería que faltan. Sin ese dato, queda "anoche".
 */
export function suggestions(lastSales: { date: string; shift: Shift } | null): string[] {
  const closed = lastSales
    ? `el ${dayLabel(lastSales.date)} ${lastSales.shift === "noche" ? "a la noche" : "al mediodía"}`
    : "anoche";
  return [
    "¿Cómo viene el viernes a la noche?",
    "¿Qué tengo que comprar para mañana?",
    `¿Cómo nos fue ${closed} contra lo previsto?`,
  ];
}

export type InputCheck = { ok: true; text: string } | { ok: false; reason: "empty" | "too_long"; excess?: number };

export function checkInput(raw: string): InputCheck {
  const text = raw.trim();
  if (text.length === 0) return { ok: false, reason: "empty" };
  if (text.length > MAX_MESSAGE_CHARS)
    return { ok: false, reason: "too_long", excess: text.length - MAX_MESSAGE_CHARS };
  return { ok: true, text };
}

const nf = new Intl.NumberFormat("es-AR");

// Texto que se muestra al lado del campo. `triedEmpty` es true si el usuario
// intentó mandar un mensaje vacío.
export function inputHint(raw: string, triedEmpty: boolean): { text: string; bad: boolean } {
  const check = checkInput(raw);
  if (!check.ok && check.reason === "too_long") {
    return {
      text: `Te pasaste por ${nf.format(check.excess ?? 0)} caracteres. El máximo es ${nf.format(MAX_MESSAGE_CHARS)}.`,
      bad: true,
    };
  }
  if (!check.ok && triedEmpty) return { text: "Escribí un mensaje antes de enviar.", bad: true };
  const len = raw.trim().length;
  if (len > MAX_MESSAGE_CHARS * 0.8)
    return { text: `${nf.format(len)} de ${nf.format(MAX_MESSAGE_CHARS)} caracteres`, bad: false };
  return { text: "Enter envía. Shift + Enter hace un salto de línea.", bad: false };
}

/** Estado del chat en palabras, para lectores de pantalla. */
export function statusLabel(status: ChatStatus): string {
  switch (status) {
    case "submitted":
      return "Pensando";
    case "streaming":
      return "Escribiendo";
    case "error":
      return "Algo falló";
    default:
      return "Listo";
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

/**
 * Une los textos de una respuesta. A veces el modelo manda el mismo texto dos veces seguidas:
 * la copia no se muestra, tampoco mientras se está escribiendo (cuando es el comienzo del anterior).
 */
export function joinTexts(texts: string[]): string {
  const kept: string[] = [];
  for (const text of texts) if (text.trim() && !kept.some((k) => k.trim().startsWith(text.trim()))) kept.push(text);
  return kept.join("\n\n");
}

/**
 * Parte el texto en palabras, cada una con los espacios que la siguen. Mientras la respuesta
 * crece, las palabras anteriores conservan su posición y solo se agregan al final.
 */
export function splitWords(text: string): string[] {
  return text.match(/\S+\s*|\s+/g) ?? [];
}

export type ResponseMetadata = {
  inputTokens: number | null;
  /** Parte de los de entrada que OpenAI ya tenía procesada y cobra más barata. */
  cachedTokens: number | null;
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
    cachedTokens: num(m.cachedTokens),
    outputTokens: num(m.outputTokens),
    durationMs: num(m.durationMs),
    toolRuns: Array.isArray(m.toolRuns) ? m.toolRuns : [],
  };
}

/** Insumos ya comprados de una lista, guardados en el mensaje por id de la tool. */
export function readBought(metadata: unknown, toolCallId: string): string[] {
  const saved = (metadata as { bought?: Record<string, unknown> } | undefined)?.bought?.[toolCallId];
  return Array.isArray(saved) ? saved.filter((name): name is string => typeof name === "string") : [];
}

/**
 * La metadata llega recién con el cierre de la respuesta: si falta, se frenó, se cortó
 * o es un mensaje viejo, y no se puede afirmar que esté completa.
 */
export function isComplete(metadata: unknown, text: string): boolean {
  return text !== "" && readMetadata(metadata).durationMs !== null;
}

/** Fuentes citadas por las tools de una respuesta, sin repetir. Si una consulta falló, su fuente no aportó nada: no va. */
export function collectSources(outputs: unknown[]): string[] {
  const all: string[] = [];
  for (const o of outputs) {
    const out = o as { ok?: unknown; source?: unknown; sources?: unknown } | undefined;
    if (out?.ok === false) continue;
    if (typeof out?.source === "string") all.push(out.source);
    if (Array.isArray(out?.sources)) all.push(...out.sources.filter((s): s is string => typeof s === "string"));
  }
  return [...new Set(all)];
}

/**
 * Saca las consultas que repiten una tarjeta: a veces el modelo llama dos veces a la misma tool y el resultado es igual.
 * No cuentan la pregunta final ni el id de la lista guardada, que no se ven en la tarjeta. Queda la primera, que ya se mostró.
 */
export function withoutRepeatedCards<T extends { type: string; state: string; output?: unknown }>(parts: T[]): T[] {
  const seen = new Set<string>();
  return parts.filter((part) => {
    if (part.state !== "output-available") return true;
    const shown = { ...(part.output as object | null), finalQuestion: undefined, listId: undefined };
    const key = `${part.type} ${JSON.stringify(shown)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const whenFormat = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Argentina/Buenos_Aires",
});

/** Día y hora de Buenos Aires de un momento guardado en UTC. */
export function formatWhen(iso: string): string {
  return whenFormat.format(new Date(iso));
}

/** Posición siguiente al acercarse al final: un quinto de lo que falta, y al menos 2 píxeles para llegar. */
export function nextScrollTop(top: number, distance: number): number {
  return top + Math.min(distance, Math.max(2, distance / 5));
}

/** ¿La vista subió porque la movió la persona? Si quedó en el final, subió porque se achicó el contenido. */
export function isUserScrollingUp(lastTop: number, top: number, distance: number): boolean {
  return top < lastTop - 1 && distance > 1;
}
