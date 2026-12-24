import { openai } from "@ai-sdk/openai";
import { after } from "next/server";
import {
  consumeStream,
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateId,
  safeValidateUIMessages,
  stepCountIs,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { z } from "zod";
import { MAX_MESSAGE_CHARS } from "@/lib/chatLimits";
import { saveMessages, saveStopped } from "@/lib/chatStore";
import { compactHistory } from "@/lib/compactHistory";
import { loadHistory } from "@/lib/data/history";
import { loadRestaurant } from "@/lib/data/restaurant";
import { loadProducts } from "@/lib/data/sales";
import { wrongDays } from "@/lib/domain/askedDates";
import { todayInBuenosAires } from "@/lib/domain/dates";
import { getEnv } from "@/lib/env";
import { buildInstructions } from "@/lib/prompts/system";
import { clientKey, createRateLimiter } from "@/lib/rateLimit";
import { closeStopped, dropEmptyAnswer } from "@/lib/stopped";
import { giveFormalTitle } from "@/lib/titles";
import { createTools } from "@/lib/tools";
import type { ToolContext } from "@/lib/tools/context";

export const maxDuration = 30;

// Al modelo le mandamos solo los últimos mensajes, y los resultados anteriores resumidos, para acotar tokens.
// En la base se guardan todos.
const MAX_HISTORY = 20;

// 10 mensajes por minuto por cliente: alcanza para usarlo y frena un loop.
const limiter = createRateLimiter(10, 60_000);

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
  const limit = limiter.check(clientKey(req));
  if (!limit.ok) {
    return Response.json(
      { error: `Mandaste muchos mensajes seguidos. Esperá ${limit.retryAfterSeconds} segundos y probá de nuevo.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "La solicitud no tiene el formato esperado." }, { status: 400 });
  }
  const { id } = parsed.data;

  // z.custom no revisa la forma de cada mensaje: lo valida el SDK, incluidos
  // los inputs y outputs de las tools contra sus schemas.
  const validated = await safeValidateUIMessages({
    messages: parsed.data.messages,
    tools: createTools({ conversationId: null }),
  });
  if (!validated.success) {
    return Response.json({ error: "Los mensajes no tienen el formato esperado." }, { status: 400 });
  }
  const messages = validated.data;

  // El cliente ya valida el input, pero el servidor no confía en eso.
  const text = lastUserText(messages);
  if (!text) {
    return Response.json({ error: "El mensaje está vacío." }, { status: 400 });
  }
  if (text.length > MAX_MESSAGE_CHARS) {
    return Response.json({ error: `El mensaje supera los ${MAX_MESSAGE_CHARS} caracteres.` }, { status: 400 });
  }

  let model;
  try {
    model = openai(getEnv().OPENAI_MODEL);
  } catch (err) {
    // Falta una variable de entorno: el detalle va al log, no al usuario.
    console.error("[chat] configuración inválida", err);
    return Response.json(
      { error: "El servidor no está bien configurado. Avisale a quien administra MuzzaBot." },
      { status: 500 },
    );
  }

  const now = new Date();
  const ctx: ToolContext = {
    conversationId: id,
    runs: [],
    pending: [],
    wrongDays: wrongDays(text, todayInBuenosAires(now)),
  };
  const startedAt = Date.now();
  let titled: Promise<void> | undefined;

  // Aunque el navegador ya se haya ido, el servidor espera a que quede todo guardado.
  const saved = Promise.withResolvers<void>();
  after(() => saved.promise);

  const stream = createUIMessageStream({
    originalMessages: messages,
    execute: async ({ writer }) => {
      // El id del mensaje del asistente lo pone el servidor, así es estable
      // antes de guardarlo.
      writer.write({ type: "start", messageId: generateId() });

      // Casi todas las consultas usan el historial: se empieza a leer ya, y queda en
      // caché mientras el modelo elige la tool. Si falla, la tool lo vuelve a pedir.
      loadHistory().catch(() => {});

      // Guardamos el mensaje del usuario antes de llamar al modelo. Si Supabase
      // falla, avisamos y seguimos: la respuesta se muestra igual.
      const saveQuestion = async () => {
        try {
          await saveMessages(id, messages);
          // Con el primer mensaje, el título se genera en paralelo: no demora la respuesta.
          if (messages.length === 1) titled = giveFormalTitle(model, id, messages);
        } catch (err) {
          console.error("[chat] no se pudo guardar el mensaje del usuario", err);
          writer.write({
            type: "data-notice",
            data: {
              message: "No pude guardar esta conversación. La respuesta se muestra, pero puede no estar al recargar.",
            },
            transient: true,
          });
        }
      };

      // La carta sale de la base, así el modelo conoce los sabores agregados.
      // Los datos del local también: los horarios y la ubicación se pueden cambiar.
      const [products, restaurant] = await Promise.all([
        loadProducts().catch((err) => {
          console.error("[chat] no se pudo leer la carta", err);
          return [];
        }),
        loadRestaurant().catch((err) => {
          console.error("[chat] no se pudieron leer los datos del local", err);
          return null;
        }),
        saveQuestion(),
      ]);

      const result = streamText({
        model,
        instructions: buildInstructions(
          now,
          products.map((p) => p.name),
          restaurant,
          ctx.wrongDays,
        ),
        // Una respuesta frenada puede tener una tool sin resultado: el modelo no la acepta y se saca.
        messages: compactHistory(
          await convertToModelMessages(closeStopped(messages.slice(-MAX_HISTORY)), { ignoreIncompleteToolCalls: true }),
        ),
        tools: createTools(ctx),
        stopWhen: stepCountIs(6),
        // Al tocar "Frenar" el navegador corta el pedido, y con esto se corta también la llamada al modelo.
        abortSignal: req.signal,
      });

      writer.merge(
        toUIMessageStream({
          stream: result.stream,
          sendStart: false,
          // Tokens y tiempos de las tools viajan en la metadata del mensaje: se
          // guardan con él y alimentan el panel de debug.
          messageMetadata: ({ part }) => {
            if (part.type !== "finish") return undefined;
            const metadata = {
              inputTokens: part.totalUsage.inputTokens ?? null,
              cachedTokens: part.totalUsage.inputTokenDetails.cacheReadTokens ?? null,
              outputTokens: part.totalUsage.outputTokens ?? null,
              durationMs: Date.now() - startedAt,
              toolRuns: ctx.runs ?? [],
            };
            console.log(
              JSON.stringify({
                event: "chat_response",
                conversationId: id,
                ...metadata,
                toolRuns: undefined,
                tools: metadata.toolRuns.map((r) => r.toolName),
              }),
            );
            return metadata;
          },
        }),
      );
    },
    // Cuando termina el stream, guardamos la conversación completa (con la respuesta).
    // Si se frenó, se guarda lo que llegó a escribir, marcado como detenido.
    // Si falló el modelo antes de responder, queda solo la pregunta.
    onEnd: async ({ messages: all, isAborted }) => {
      if (isAborted) console.log(JSON.stringify({ event: "chat_stopped", conversationId: id }));
      try {
        await (isAborted ? saveStopped(id, all) : saveMessages(id, dropEmptyAnswer(all)));
      } catch (err) {
        console.error("[chat] no se pudo guardar la respuesta", err);
      }
      // El stream cierra con el título ya guardado, así el cliente lo encuentra al refrescar la lista.
      await titled;
      // Los registros de las tools ya suelen estar guardados; se espera por si falta alguno.
      await Promise.all(ctx.pending ?? []);
      saved.resolve();
    },
    // Mensaje entendible para el usuario; el detalle queda en los logs del servidor.
    onError: (error) => {
      console.error("[chat] error en el stream", error);
      return "No pude generar la respuesta. Probá de nuevo en un momento.";
    },
  });

  // consumeStream lee el stream hasta el final aunque el navegador corte: sin eso, onEnd no se entera de que se frenó.
  return createUIMessageStreamResponse({ stream, consumeSseStream: consumeStream });
}
