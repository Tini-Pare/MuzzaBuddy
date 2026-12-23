import { getToolName, isToolUIPart, type UIMessage } from "ai";

// Una respuesta que se frenó a la mitad. El navegador y el servidor la marcan igual,
// así al recargar se ve lo mismo que quedó en la pantalla.

export function markStopped(message: UIMessage): UIMessage {
  return { ...message, metadata: { ...(message.metadata as object | undefined), stopped: true } };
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
