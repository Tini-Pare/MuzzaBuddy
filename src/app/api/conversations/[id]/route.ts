import { z } from "zod";
import { MAX_TITLE_CHARS } from "@/lib/chatLimits";
import { deleteConversation, loadChat, renameConversation } from "@/lib/chatStore";
import { denyWithoutSession } from "@/lib/session";

type Context = { params: Promise<{ id: string }> };

// La usa la barra lateral para precargar una conversación al pasar el mouse.
export async function GET(req: Request, { params }: Context) {
  const denied = denyWithoutSession(req);
  if (denied) return denied;
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return Response.json({ error: "El id de la conversación no es válido." }, { status: 400 });
  try {
    return Response.json(await loadChat(id.data), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[conversations] no se pudo cargar", err);
    return Response.json({ error: "No pude cargar la conversación." }, { status: 500 });
  }
}

const RenameSchema = z.object({
  title: z
    .string()
    .transform((t) => t.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(1).max(MAX_TITLE_CHARS)),
});

export async function PATCH(req: Request, { params }: Context) {
  const denied = denyWithoutSession(req);
  if (denied) return denied;
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return Response.json({ error: "El id de la conversación no es válido." }, { status: 400 });
  const body = RenameSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return Response.json(
      { error: `El nombre tiene que tener entre 1 y ${MAX_TITLE_CHARS} caracteres.` },
      { status: 400 },
    );
  }
  try {
    const found = await renameConversation(id.data, body.data.title);
    if (!found) return Response.json({ error: "Esa conversación ya no existe." }, { status: 404 });
  } catch (err) {
    console.error("[conversations] no se pudo renombrar", err);
    return Response.json({ error: "No pude cambiar el nombre." }, { status: 500 });
  }
  return Response.json({ ok: true });
}

// Borrar dos veces da el mismo resultado: si la conversación ya no está, también responde ok.
export async function DELETE(req: Request, { params }: Context) {
  const denied = denyWithoutSession(req);
  if (denied) return denied;
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return Response.json({ error: "El id de la conversación no es válido." }, { status: 400 });
  try {
    await deleteConversation(id.data);
  } catch (err) {
    console.error("[conversations] no se pudo eliminar", err);
    return Response.json({ error: "No pude eliminar la conversación." }, { status: 500 });
  }
  return Response.json({ ok: true });
}
