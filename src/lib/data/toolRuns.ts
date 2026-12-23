import { getSupabase } from "@/lib/supabase";

export async function saveToolRun(row: {
  conversationId: string;
  toolCallId: string;
  toolName: string;
  input: unknown;
  output: unknown;
  status: "ok" | "error";
  latencyMs: number;
  errorMessage: string | null;
  sourceUrl: string | null;
}) {
  const { error } = await getSupabase()
    .from("tool_runs")
    .insert({
      conversation_id: row.conversationId,
      tool_call_id: row.toolCallId,
      tool_name: row.toolName,
      input: row.input ?? {},
      output: row.output ?? null,
      status: row.status,
      latency_ms: row.latencyMs,
      error_message: row.errorMessage,
      source_url: row.sourceUrl,
      fetched_at: new Date().toISOString(),
    });
  if (error) throw error;
}
