import { z } from "zod";
import { searchPlaces } from "@/lib/clients/openMeteoPlaces";
import { describeFailure } from "@/lib/http";
import { denyWithoutSession } from "@/lib/session";

const Query = z.string().trim().min(2).max(80);

/** Busca un barrio o localidad para la ubicación del local: /api/places?q=Caballito */
export async function GET(req: Request) {
  const denied = denyWithoutSession(req);
  if (denied) return denied;
  const q = Query.safeParse(new URL(req.url).searchParams.get("q"));
  if (!q.success)
    return Response.json({ error: "Escribí al menos dos letras del barrio o la localidad." }, { status: 400 });
  const result = await searchPlaces(q.data);
  if (!result.ok)
    return Response.json({ error: `No pude buscar el lugar: ${describeFailure(result)}.` }, { status: 502 });
  return Response.json({ places: result.places });
}
