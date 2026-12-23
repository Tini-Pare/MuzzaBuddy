import { z } from "zod";
import { saveFeedback } from "@/lib/chatStore";
import { denyWithoutSession } from "@/lib/session";

const BodySchema = z.object({
  messageId: z.string().min(1).max(100),
  rating: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
  comment: z.string().trim().max(1000).nullable().optional(),
});

export async function POST(req: Request) {
  const denied = denyWithoutSession(req);
  if (denied) return denied;
  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return Response.json({ error: "La calificación no tiene el formato esperado." }, { status: 400 });
  const { messageId, rating, comment } = parsed.data;
  try {
    await saveFeedback(messageId, rating, comment || null);
  } catch (err) {
    console.error("[feedback] no se pudo guardar", err);
    return Response.json({ error: "No pude guardar tu calificación." }, { status: 500 });
  }
  return Response.json({ ok: true });
}
