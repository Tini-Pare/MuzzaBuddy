import type { UIMessage } from "ai";
import { DEMO_RESTAURANT_ID, getSupabase } from "@/lib/supabase";

export type ConversationSummary = { id: string; title: string; updatedAt: string };

const TITLE_MAX = 60;

// El título de una conversación es el comienzo del primer mensaje del usuario.
export function conversationTitle(messages: UIMessage[]): string | null {
  const first = messages.find((m) => m.role === "user");
  if (!first) return null;
  const text = first.parts
    .map((p) => (p.type === "text" ? p.text : ""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  return text.length > TITLE_MAX ? `${text.slice(0, TITLE_MAX - 1)}…` : text;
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
