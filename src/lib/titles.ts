import { generateText, Output, type LanguageModel, type UIMessage } from "ai";
import { z } from "zod";
import { MAX_TITLE_CHARS } from "@/lib/chatLimits";
import { conversationTitle, replaceTitle } from "@/lib/chatStore";
import { fixDayNames, wrongDays } from "@/lib/domain/askedDates";
import { addDays, dayLabel, todayInBuenosAires } from "@/lib/domain/dates";

const TitleSchema = z.object({ title: z.string().trim().min(1).max(MAX_TITLE_CHARS) });

/** El calendario va escrito porque el modelo se equivoca al calcular en qué fecha cae cada día. */
function instructions(now: Date, message: string) {
  const today = todayInBuenosAires(now);
  const days = (from: number, count: number) =>
    Array.from({ length: count }, (_, i) => dayLabel(addDays(today, from + i))).join(", ");
  const mistakes = wrongDays(message, today)
    .map((w) => `\n  En este mensaje hay un error: ${w.note} Usá esa fecha con el día corregido.`)
    .join("");
  return `Ponés títulos a las conversaciones de MuzzaBot, el asistente de una pizzería: demanda, compras, ventas, stock, clima y partidos.
Te paso el primer mensaje del usuario. No lo respondas: devolvé un título que diga de qué trata.
- En español, formal e impersonal, de 3 a 8 palabras y hasta ${MAX_TITLE_CHARS} letras.
- Mayúscula solo al principio y en nombres propios. Sin comillas, emojis, signos de pregunta ni punto final.
- No agregues datos que el mensaje no dice.
- Si habla de un día, poné el día con su fecha, y el turno si lo dice: dentro de un mes, "ayer" o "el viernes" ya no dicen cuál era.
  Hoy es ${dayLabel(today)}. Los días que siguen: ${days(1, 13)}. Los que pasaron: ${days(-7, 7)}.
  Si habla de ventas que ya fueron es el último que pasó; si no, el próximo.${mistakes}
Ejemplos (con otras fechas):
"che cómo viene el viernes a la noche?" → "Pronóstico del viernes 14/8, noche"
"cómo viene el finde" → "Pronóstico del sábado 15/8 y domingo 16/8"
"qué compro para el sábado" → "Lista de compras del sábado 15/8"
"cómo nos fue ayer?" → "Resumen de ventas del martes 11/8"
"cuál es la más vendida?" → "Pizza más vendida"
"hola" → "Consulta general" (solo para saludos sin ningún tema)`;
}

/**
 * Cambia el título provisorio (el comienzo del primer mensaje) por uno formal escrito por el modelo.
 * Nunca lanza: si el modelo o la base fallan, queda el provisorio y el chat sigue igual.
 */
export async function giveFormalTitle(
  model: LanguageModel,
  conversationId: string,
  messages: UIMessage[],
  now = new Date(),
) {
  const provisional = conversationTitle(messages);
  if (!provisional) return;
  try {
    const { output } = await generateText({
      model,
      instructions: instructions(now, provisional),
      prompt: provisional,
      output: Output.object({ schema: TitleSchema }),
      timeout: 8_000,
      maxRetries: 1,
    });
    await replaceTitle(conversationId, provisional, fixDayNames(output.title, todayInBuenosAires(now)));
  } catch (err) {
    console.error("[titles] no se pudo generar el título", err);
  }
}
