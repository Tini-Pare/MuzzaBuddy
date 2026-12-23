import type { Tool } from "ai";
import { saveToolRun } from "@/lib/data/toolRuns";
import type { ToolContext } from "./context";

type Output = { ok?: boolean; reason?: unknown; source?: unknown; sources?: unknown };

function firstSource(output: Output | undefined): string | null {
  if (typeof output?.source === "string") return output.source;
  if (Array.isArray(output?.sources) && typeof output.sources[0] === "string") return output.sources[0];
  return null;
}

/**
 * Envuelve el execute de una tool para medir cuánto tarda y cómo termina.
 * Guarda una fila en tool_runs (si falla, solo se loguea) y la agrega a
 * ctx.runs para mandarla en la metadata del mensaje.
 */
export function withRunLog<T extends Tool>(name: string, t: T, ctx: ToolContext, now = () => performance.now()): T {
  const execute = t.execute;
  if (!execute) return t;
  const run = async (input: unknown, options: { toolCallId: string }, onLog: (log: Promise<void>) => void) => {
    const start = now();
    let output: Output | undefined;
    let errorMessage: string | null = null;
    try {
      output = (await execute(input as never, options as never)) as Output;
      if (output?.ok === false && typeof output.reason === "string") errorMessage = output.reason;
      return output;
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : "error desconocido";
      throw err;
    } finally {
      const latencyMs = Math.round(now() - start);
      const status = errorMessage ? "error" : "ok";
      ctx.runs?.push({ toolCallId: options.toolCallId, toolName: name, status, latencyMs });
      console.log(
        JSON.stringify({
          event: "tool_run",
          conversationId: ctx.conversationId,
          tool: name,
          status,
          latencyMs,
          error: errorMessage,
        }),
      );
      if (ctx.conversationId) {
        const log = saveToolRun({
          conversationId: ctx.conversationId,
          toolCallId: options.toolCallId,
          toolName: name,
          input,
          output,
          status,
          latencyMs,
          errorMessage,
          sourceUrl: firstSource(output),
        }).catch((err) => console.error("[tool_runs] no se pudo guardar", err));
        if (ctx.pending) onLog(log);
        else await log;
      }
    }
  };
  const wrapped = (input: unknown, options: { toolCallId: string }) => {
    let log: Promise<void> | undefined;
    const running = run(input, options, (saving) => (log = saving));
    ctx.pending?.push(
      running.then(
        () => log,
        () => log,
      ),
    );
    return running;
  };
  return { ...t, execute: wrapped } as T;
}
