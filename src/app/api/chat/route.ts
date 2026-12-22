import { openai } from "@ai-sdk/openai";
import { convertToModelMessages, stepCountIs, streamText, type UIMessage } from "ai";
import { z } from "zod";
import { MAX_MESSAGE_CHARS } from "@/lib/chatLimits";
import { getEnv } from "@/lib/env";
import { buildInstructions } from "@/lib/prompts/system";
import { tools } from "@/lib/tools";

export const maxDuration = 30;

// Al modelo le mandamos solo los últimos mensajes, para acotar tokens.
const MAX_HISTORY = 20;

const BodySchema = z.object({
  id: z.uuid(),
  messages: z.array(z.custom<UIMessage>()).min(1).max(200),
});

function lastUserText(messages: UIMessage[]) {
  const last = messages.at(-1);
  if (last?.role !== "user") return null;
  return last.parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("")
    .trim();
}

export async function POST(req: Request) {
  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "La solicitud no tiene el formato esperado." }, { status: 400 });
  }
  const { messages } = parsed.data;

  // El cliente ya valida el input, pero el servidor no confía en eso.
  const text = lastUserText(messages);
  if (!text) {
    return Response.json({ error: "El mensaje está vacío." }, { status: 400 });
  }
  if (text.length > MAX_MESSAGE_CHARS) {
    return Response.json({ error: `El mensaje supera los ${MAX_MESSAGE_CHARS} caracteres.` }, { status: 400 });
  }

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

  let model;
  try {
    model = openai(getEnv().OPENAI_MODEL);
  } catch (err) {
    // Falta una variable de entorno: el detalle va al log, no al usuario.
    console.error("[chat] configuración inválida", err);
    return Response.json({ error: "El servidor no está bien configurado. Avisale a quien administra MuzzaBot." }, { status: 500 });
  }

  const result = streamText({
    model,
    instructions: buildInstructions(today),
    messages: await convertToModelMessages(messages.slice(-MAX_HISTORY)),
    tools,
    stopWhen: stepCountIs(5),
  });

  return result.toUIMessageStreamResponse({
    originalMessages: messages,
    // Mensaje entendible para el usuario; el detalle queda en los logs del servidor.
    onError: (error) => {
      console.error("[chat] error en el stream", error);
      return "No pude generar la respuesta. Probá de nuevo en un momento.";
    },
  });
}
