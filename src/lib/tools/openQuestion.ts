import type { ModelMessage } from "ai";
import { z } from "zod";

/** Lo completa el modelo, que es quien entiende la charla; preguntar o no lo decide el código. */
export const OpenConfirmed = z
  .boolean()
  .optional()
  .describe(
    'Solo en Nochebuena, Navidad, Fin de Año o Año Nuevo: true si la persona ya dijo que ese día abren ("abrimos normal", "abrimos solo a la noche"), antes o en este mensaje. Preguntar cuántas pizzas vende o prepara no es decir que abre',
  );

type Special = { specialDay?: string | null };
type Result = { ok: boolean } & Special & { shifts?: Special[]; days?: Special[] };

const textOf = ({ content }: ModelMessage) =>
  typeof content === "string" ? content : content.map((p) => (p.type === "text" ? p.text : "")).join(" ");

/** ¿El bot ya preguntó por esa fiesta en esta charla? Repetirlo en cada respuesta cansa. */
const alreadyAsked = (messages: ModelMessage[], name: string) =>
  messages.some((m) => m.role === "assistant" && /¿[^?]*abren/i.test(textOf(m)) && textOf(m).includes(name));

/** Si el resultado cae en una fiesta y nadie dijo si abren, le suma la pregunta con la que hay que terminar. */
export function withOpenQuestion<T extends { ok: boolean }>(
  result: T,
  confirmed = false,
  messages: ModelMessage[] = [],
): T & { finalQuestion?: string } {
  const { ok, specialDay, shifts = [], days = [] } = result as Result;
  if (!ok || confirmed) return result;
  const found = [specialDay, ...[...shifts, ...days].map((s) => s.specialDay)].flatMap((name) => name ?? []);
  const names = [...new Set(found)].filter((name) => !alreadyAsked(messages, name));
  if (names.length === 0) return result;
  return { ...result, finalQuestion: `¿Abren en ${names.join(" y ")}? ¿En qué turnos?` };
}
