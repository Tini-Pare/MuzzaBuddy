import { z } from "zod";
import { MAX_CSV_CHARS } from "@/lib/domain/salesCsv";
import { importSales, lastLoad } from "@/lib/salesImport";
import { denyWithoutSession } from "@/lib/session";

export const maxDuration = 30;

const BodySchema = z.object({
  csv: z.string().min(1).max(MAX_CSV_CHARS),
  confirm: z.boolean(),
});

/** Hasta cuándo hay ventas y cuándo se cargaron. Se muestra antes de elegir el archivo. */
export async function GET(req: Request) {
  const denied = denyWithoutSession(req);
  if (denied) return denied;
  try {
    return Response.json(await lastLoad(), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[sales/import] no se pudo leer la última carga", err);
    return Response.json({ error: "No pude leer cuándo fue la última carga." }, { status: 500 });
  }
}

/** Con confirm: false devuelve la vista previa; con confirm: true guarda. */
export async function POST(req: Request) {
  const denied = denyWithoutSession(req);
  if (denied) return denied;
  const body = BodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "El archivo está vacío o pesa más de 1 MB." }, { status: 400 });
  try {
    const result = await importSales(body.data.csv, body.data.confirm);
    return Response.json(result, { status: result.ok ? 200 : 422 });
  } catch (err) {
    console.error("[sales/import] no se pudo importar", err);
    return Response.json(
      {
        error:
          "No pude leer o guardar las ventas. Probá de nuevo: importar dos veces el mismo archivo no duplica nada.",
      },
      { status: 500 },
    );
  }
}
