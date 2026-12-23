import type { UIMessage } from "ai";
import type { Feedback } from "@/lib/chatStore";

// Lo que tiene que sobrevivir al cambiar de conversación: cada una monta un Chat nuevo
// y pierde su estado. Vive en la memoria de la pestaña y se borra al recargar.
// En el servidor nunca se escribe (solo se usa desde eventos y efectos).

export type RecentChat = { messages: UIMessage[]; feedback: Record<string, Feedback> };
export type Rating = 1 | -1 | 0;

const MAX_RECENT = 10;
const recent = new Map<string, RecentChat>();
const ratings = new Map<string, Rating>();

/** Guarda la conversación como la más reciente; si hay más de 10, sale la que hace más que no se usa. */
export function rememberChat(id: string, chat: RecentChat) {
  recent.delete(id);
  recent.set(id, chat);
  if (recent.size > MAX_RECENT) recent.delete(recent.keys().next().value!);
}

export function recallChat(id: string): RecentChat | null {
  return recent.get(id) ?? null;
}

export function forgetChat(id: string) {
  recent.delete(id);
}

const loading = new Map<string, Promise<RecentChat | null>>();

/** La precarga en curso de una conversación, si hay. */
export function pendingChat(id: string) {
  return loading.get(id) ?? null;
}

/** Trae una conversación antes de abrirla. Si falla no pasa nada: al abrirla se carga como siempre. */
export function preloadChat(id: string) {
  if (recent.has(id) || loading.has(id)) return;
  const request = (async () => {
    try {
      const res = await fetch(`/api/conversations/${id}`);
      if (!res.ok) return null;
      const chat = (await res.json()) as RecentChat;
      if (chat.messages.length === 0) return null;
      // Si mientras tanto se abrió, lo que ya está guardado es más nuevo.
      if (!recent.has(id)) rememberChat(id, chat);
      return recallChat(id);
    } catch {
      return null;
    } finally {
      loading.delete(id);
    }
  })();
  loading.set(id, request);
}

export function rememberRating(messageId: string, rating: Rating) {
  ratings.set(messageId, rating);
}

/** La calificación puesta en esta sesión o, si no hubo, la que vino del servidor. */
export function recallRating(messageId: string, feedback: Record<string, Feedback>): Rating {
  return ratings.get(messageId) ?? feedback[messageId]?.rating ?? 0;
}

type BoughtChange = { conversationId: string; messageId: string; toolCallId: string; bought: string[] };

const bought = new Map<string, string[]>();
// Cambios que esperan a que termine el pedido en curso: de cada lista solo importa el último.
const waiting = new Map<string, BoughtChange>();
let sending: Promise<boolean> | null = null;

/** Los insumos marcados de una lista en esta sesión, si se tocó. */
export function recallBought(toolCallId: string): string[] | null {
  return bought.get(toolCallId) ?? null;
}

async function sendBought({ conversationId, ...change }: BoughtChange): Promise<boolean> {
  try {
    const res = await fetch(`/api/conversations/${conversationId}/bought`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(change),
      keepalive: true, // termina aunque se cierre la página
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function sendWaiting(): Promise<boolean> {
  let ok = true;
  for (const [key, change] of waiting) {
    waiting.delete(key);
    ok = (await sendBought(change)) && ok;
  }
  sending = null;
  return ok;
}

/** Guarda los insumos marcados, de a un pedido por vez para que no se pisen. */
export function saveBought(change: BoughtChange): Promise<boolean> {
  bought.set(change.toolCallId, change.bought);
  waiting.set(change.toolCallId, change);
  sending ??= sendWaiting();
  return sending;
}

/** Al recargar o cerrar la página sale enseguida lo que estaba esperando. */
export function flushBought() {
  for (const change of waiting.values()) void sendBought(change);
  waiting.clear();
}

// Lo que se escribe mientras la conversación nueva está en camino pasa al Chat que se monta después.
let draft = "";
export const getDraft = () => draft;
export function setDraft(text: string) {
  draft = text;
}

// Mensaje enviado antes de que llegara la conversación: lo manda el Chat al que iba dirigido.
// to es null si era para una conversación nueva, que todavía no tiene Chat.
let outbox: { to: string | null; text: string } | null = null;
export const getOutbox = () => outbox;
export function setOutbox(message: typeof outbox) {
  outbox = message;
}
export function takeOutbox(id: string): string | null {
  if (!outbox || (outbox.to !== null && outbox.to !== id)) return null;
  const { text } = outbox;
  outbox = null;
  return text;
}

let debugOpen = false;
const listeners = new Set<() => void>();
export const getDebugOpen = () => debugOpen;
export function setDebugOpen(open: boolean) {
  debugOpen = open;
  listeners.forEach((listener) => listener());
}
export function subscribeDebug(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
