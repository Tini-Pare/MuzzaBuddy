import { getToolName, isToolUIPart, type UIMessage } from "ai";

// Una respuesta que se frenó a la mitad. El navegador y el servidor la marcan igual,
// así al recargar se ve lo mismo que quedó en la pantalla.

const mark = (message: UIMessage): UIMessage => ({
  ...message,
  metadata: { ...(message.metadata as object | undefined), stopped: true },
});

/** ¿Llegó a escribir o a consultar algo? */
const hasContent = (message: UIMessage) =>
  maySaved(message) ||
  message.parts.some(
    (part) =>
      (part.type === "text" && part.text.trim() !== "") || (isToolUIPart(part) && part.state === "output-available"),
  );

/** Saca la última respuesta si no llegó a empezar, porque se frenó o porque falló el modelo. */
export function dropEmptyAnswer(messages: UIMessage[]): UIMessage[] {
  const last = messages.at(-1);
  return last?.role === "assistant" && !hasContent(last) ? messages.slice(0, -1) : messages;
}

/** Marca el último mensaje. Si la respuesta no llegó a empezar se descarta, y la marca va en la pregunta. */
export function markStopped(messages: UIMessage[]): UIMessage[] {
  const kept = dropEmptyAnswer(messages);
  return kept.map((m, i) => (i === kept.length - 1 ? mark(m) : m));
}

export function isStopped(message: UIMessage): boolean {
  return (message.metadata as { stopped?: unknown } | undefined)?.stopped === true;
}

/**
 * ¿Se frenó justo mientras se guardaban ventas o stock? El guardado que ya empezó termina igual,
 * para no dejar los datos a medias, pero su resultado no llegó a la respuesta.
 */
export function maySaved(message: UIMessage): boolean {
  return message.parts.some(
    (part) =>
      isToolUIPart(part) &&
      ["saveShiftSales", "updateStock"].includes(getToolName(part)) &&
      part.state === "input-available" &&
      (part.input as { confirm?: unknown }).confirm === true,
  );
}
