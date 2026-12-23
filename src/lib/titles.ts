import { generateText, Output, type LanguageModel, type UIMessage } from "ai";
import { z } from "zod";
import { MAX_TITLE_CHARS } from "@/lib/chatLimits";
import { conversationTitle, replaceTitle } from "@/lib/chatStore";

const TitleSchema = z.object({ title: z.string().trim().min(1).max(MAX_TITLE_CHARS) });

const INSTRUCTIONS = `Ponés títulos a las conversaciones de MuzzaBot, el asistente de una pizzería: demanda, compras, ventas, stock, clima y partidos.
Te paso el primer mensaje del usuario. No lo respondas: devolvé un título que diga de qué trata.
- En español, formal e impersonal, de 3 a 6 palabras.
- Mayúscula solo al principio y en nombres propios. Sin comillas, emojis, signos de pregunta ni punto final.
- No agregues datos que el mensaje no dice.
Ejemplos:
"che cómo viene el viernes a la noche?" → "Pronóstico del viernes a la noche"
"cómo viene el finde" → "Pronóstico del fin de semana"
"qué compro para el sábado" → "Lista de compras del sábado"
"cómo nos fue ayer?" → "Resumen de ventas de ayer"
"hola" → "Consulta general" (solo para saludos sin ningún tema)`;

/**
 * Cambia el título provisorio (el comienzo del primer mensaje) por uno formal escrito por el modelo.
 * Nunca lanza: si el modelo o la base fallan, queda el provisorio y el chat sigue igual.
 */
export async function giveFormalTitle(model: LanguageModel, conversationId: string, messages: UIMessage[]) {
  const provisional = conversationTitle(messages);
  if (!provisional) return;
  try {
    const { output } = await generateText({
      model,
      instructions: INSTRUCTIONS,
      prompt: provisional,
      output: Output.object({ schema: TitleSchema }),
      timeout: 8_000,
      maxRetries: 1,
    });
    await replaceTitle(conversationId, provisional, output.title);
  } catch (err) {
    console.error("[titles] no se pudo generar el título", err);
  }
}
