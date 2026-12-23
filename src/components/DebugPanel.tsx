"use client";

import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { readMetadata } from "./chatUi";
import { formatNumber } from "./cardsUi";

/**
 * Muestra cómo se resolvió una respuesta: qué tools eligió el modelo, en qué
 * orden, con qué argumentos, qué devolvieron, cuánto tardaron y los tokens.
 * Todo sale del mensaje guardado: no muestra claves ni datos del servidor.
 */
export function DebugPanel({ message, onClose }: { message: UIMessage | null; onClose: () => void }) {
  const meta = message ? readMetadata(message.metadata) : null;
  const tools = message ? message.parts.filter(isToolUIPart) : [];
  const latency = new Map(meta?.toolRuns.map((r) => [r.toolCallId, r.latencyMs]) ?? []);
  const slowest = Math.max(1, ...latency.values());

  return (
    <aside aria-label="Panel de debug">
      <div className="pan">
        <div>
          <h2>Cómo lo resolvió</h2>
          <button className="round" type="button" aria-label="Cerrar debug" onClick={onClose}>
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div id="tr">
          {!message || !meta ? (
            <p className="note">
              Hacé una pregunta y acá vas a ver qué tools eligió el modelo, con qué datos y cuánto tardaron.
            </p>
          ) : (
            <>
              <div className="nums">
                <div>
                  <b>{meta.inputTokens === null ? "–" : formatNumber(meta.inputTokens)}</b>tokens de entrada
                  {meta.cachedTokens ? ` (${formatNumber(meta.cachedTokens)} en caché)` : ""}
                </div>
                <div>
                  <b>{meta.outputTokens === null ? "–" : formatNumber(meta.outputTokens)}</b>tokens de salida
                </div>
                <div>
                  <b>{meta.durationMs === null ? "–" : formatNumber(Math.round(meta.durationMs / 100) / 10)}</b>segundos
                  en total
                </div>
              </div>
              <div>
                <h3>{tools.length ? "Tools que eligió, en orden" : "No llamó ninguna tool"}</h3>
                {tools.map((part) => {
                  const ms = latency.get(part.toolCallId);
                  const output =
                    part.state === "output-available"
                      ? part.output
                      : part.state === "output-error"
                        ? { error: part.errorText }
                        : null;
                  const bad = part.state === "output-error" || (output as { ok?: boolean } | null)?.ok === false;
                  return (
                    <details key={part.toolCallId} className={bad ? "bad" : undefined}>
                      <summary>
                        <div>
                          <code>{getToolName(part)}</code>
                          <b>{bad ? "Falló" : ms === undefined ? "" : `${formatNumber(ms)} ms`}</b>
                        </div>
                        <div className="wf">
                          <i style={{ ["--w" as string]: `${Math.max(3, ((ms ?? 0) / slowest) * 100)}%` }} />
                        </div>
                      </summary>
                      <pre>
                        {`Entrada ${JSON.stringify(part.input, null, 2)}\n\nSalida${bad ? "" : ", validada"} ${JSON.stringify(output, null, 2)}`}
                      </pre>
                    </details>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
