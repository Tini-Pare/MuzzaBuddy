import type { ModelMessage } from "ai";

/** Lo que lee el modelo si quiso guardar algo que el usuario todavía no vio. */
export const NOT_SAVED_YET =
  "NO se guardó: primero mostrá lo que entendiste y preguntá si está bien. Cuando el usuario conteste que sí, llamá de nuevo esta tool con confirm: true; recién ahí se guarda.";

type Line = { ingredient?: string; quantity?: number; product?: string; units?: number };
type Preview = {
  ok?: boolean;
  saved?: boolean;
  date?: string;
  shift?: string;
  ordersCount?: number;
  understood?: Line[];
};

/** Lo que se va a guardar, sin importar el orden ni cómo se escribió cada nombre. */
function contentOf({ date, shift, ordersCount, understood = [] }: Preview): string {
  const lines = understood.map((l) => `${l.ingredient ?? l.product}: ${l.quantity ?? l.units}`).sort();
  return JSON.stringify([date, shift, ordersCount, lines]);
}

/**
 * ¿El usuario ya vio exactamente esto y después escribió? Busca el último resultado de la tool
 * anterior al último mensaje del usuario. Así el modelo no puede guardar sin mostrar antes,
 * ni guardar algo distinto de lo que mostró.
 */
export function wasShownBefore(messages: ModelMessage[], toolName: string, preview: Preview): boolean {
  const lastUser = messages.findLastIndex((m) => m.role === "user");
  const shown = messages
    .slice(0, Math.max(lastUser, 0))
    .flatMap((m) => (m.role === "tool" ? m.content : []))
    .findLast((part) => part.type === "tool-result" && part.toolName === toolName);
  if (shown?.type !== "tool-result" || shown.output.type !== "json") return false;
  const output = shown.output.value as Preview | null;
  return output?.ok === true && output.saved === false && contentOf(output) === contentOf(preview);
}
