import type { UIMessage } from "ai";
import { MAX_TITLE_CHARS } from "@/lib/chatLimits";
import { markStopped } from "@/lib/stopped";
import { DEMO_RESTAURANT_ID, getSupabase } from "@/lib/supabase";

export type ConversationSummary = { id: string; title: string; updatedAt: string };

// Título provisorio: el comienzo del primer mensaje del usuario. Queda si el modelo no puede escribir uno (ver titles.ts).
export function conversationTitle(messages: UIMessage[]): string | null {
  const first = messages.find((m) => m.role === "user");
  if (!first) return null;
  const text = first.parts
    .map((p) => (p.type === "text" ? p.text : ""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  return text.length > MAX_TITLE_CHARS ? `${text.slice(0, MAX_TITLE_CHARS - 1)}…` : text;
}

export async function loadMessages(conversationId: string): Promise<UIMessage[]> {
  const { data, error } = await getSupabase()
    .from("messages")
    .select("id, role, parts, metadata")
    .eq("conversation_id", conversationId)
    .order("seq");
  if (error) throw error;
  return (data ?? []) as UIMessage[];
}

export async function listConversations(limit = 20): Promise<ConversationSummary[]> {
  const { data, error } = await getSupabase()
    .from("conversations")
    .select("id, title, updated_at")
    .eq("restaurant_id", DEMO_RESTAURANT_ID)
    .order("updated_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((c) => ({ id: c.id, title: c.title ?? "Conversación sin título", updatedAt: c.updated_at }));
}

/** Devuelve false si la conversación ya no existe. */
export async function renameConversation(conversationId: string, title: string): Promise<boolean> {
  const { data, error } = await getSupabase()
    .from("conversations")
    .update({ title })
    .eq("id", conversationId)
    .eq("restaurant_id", DEMO_RESTAURANT_ID)
    .select("id");
  if (error) throw error;
  return (data ?? []).length > 0;
}

/** Cambia el título solo si sigue siendo `current`: uno puesto a mano no se pisa. */
export async function replaceTitle(conversationId: string, current: string, title: string) {
  const { error } = await getSupabase()
    .from("conversations")
    .update({ title })
    .eq("id", conversationId)
    .eq("restaurant_id", DEMO_RESTAURANT_ID)
    .eq("title", current);
  if (error) throw error;
}

/** Los mensajes, sus calificaciones y los registros de tools se borran en cascada; las listas de compras quedan. */
export async function deleteConversation(conversationId: string) {
  const { error } = await getSupabase()
    .from("conversations")
    .delete()
    .eq("id", conversationId)
    .eq("restaurant_id", DEMO_RESTAURANT_ID);
  if (error) throw error;
}

export async function saveMessages(conversationId: string, messages: UIMessage[]) {
  const supabase = getSupabase();

  // ignoreDuplicates: si la conversación ya existe no se toca (ni su título).
  const conv = await supabase
    .from("conversations")
    .upsert(
      { id: conversationId, restaurant_id: DEMO_RESTAURANT_ID, title: conversationTitle(messages) },
      { onConflict: "id", ignoreDuplicates: true },
    );
  if (conv.error) throw conv.error;

  // Los mensajes que ya estaban se ignoran; solo entran los nuevos, en orden.
  const rows = messages.map((m) => ({
    id: m.id,
    conversation_id: conversationId,
    role: m.role,
    parts: m.parts,
    metadata: m.metadata ?? {},
  }));
  const res = await supabase.from("messages").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
  if (res.error) throw res.error;
}

/** Guarda una conversación que se frenó. La pregunta ya estaba guardada: si la marca quedó en ella, hay que agregársela. */
export async function saveStopped(conversationId: string, messages: UIMessage[]) {
  const stopped = markStopped(messages);
  await saveMessages(conversationId, stopped);
  const last = stopped.at(-1);
  if (last?.role !== "user") return;
  const { error } = await getSupabase()
    .from("messages")
    .update({ metadata: last.metadata })
    .eq("id", last.id)
    .eq("conversation_id", conversationId);
  if (error) throw error;
}

/**
 * Anota en el mensaje qué insumos de una de sus listas ya se compraron (`bought`, por id de la tool).
 * Devuelve false si el mensaje no existe en esa conversación.
 */
export async function saveBought(conversationId: string, messageId: string, toolCallId: string, bought: string[]) {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("messages")
    .select("metadata")
    .eq("id", messageId)
    .eq("conversation_id", conversationId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return false;
  const metadata = { ...data.metadata, bought: { ...data.metadata.bought, [toolCallId]: bought } };
  const res = await supabase.from("messages").update({ metadata }).eq("id", messageId);
  if (res.error) throw res.error;
  return true;
}

export type Feedback = { rating: 1 | -1; comment: string | null };

/** Calificaciones de los mensajes de una conversación, por id de mensaje. */
export async function loadFeedback(messageIds: string[]): Promise<Record<string, Feedback>> {
  if (messageIds.length === 0) return {};
  const { data, error } = await getSupabase()
    .from("message_feedback")
    .select("message_id, rating, comment")
    .in("message_id", messageIds);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((f) => [f.message_id, { rating: f.rating, comment: f.comment }]));
}

/** Los mensajes de una conversación con sus calificaciones. */
export async function loadChat(conversationId: string) {
  const messages = await loadMessages(conversationId);
  const feedback = await loadFeedback(messages.filter((m) => m.role === "assistant").map((m) => m.id));
  return { messages, feedback };
}

/** Una calificación por mensaje: cambiarla la reemplaza y 0 la borra. */
export async function saveFeedback(messageId: string, rating: 1 | -1 | 0, comment: string | null) {
  const supabase = getSupabase();
  if (rating === 0) {
    const { error } = await supabase.from("message_feedback").delete().eq("message_id", messageId);
    if (error) throw error;
    return;
  }
  const { error } = await supabase
    .from("message_feedback")
    .upsert(
      { message_id: messageId, rating, comment, updated_at: new Date().toISOString() },
      { onConflict: "message_id" },
    );
  if (error) throw error;
}
