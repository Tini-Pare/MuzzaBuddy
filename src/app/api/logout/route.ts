import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";

// La llama un <form> común: el 303 hace que el navegador cargue /login de cero y
// se borre lo que la pestaña tenía en memoria (conversaciones recientes, borrador).
export async function POST(req: Request) {
  (await cookies()).delete(SESSION_COOKIE);
  return NextResponse.redirect(new URL("/login", req.url), 303);
}
