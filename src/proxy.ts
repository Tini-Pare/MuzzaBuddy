import { NextResponse, type NextRequest } from "next/server";
import { readSessionToken, SESSION_COOKIE } from "@/lib/session";

const PUBLIC_PATHS = ["/login", "/api/login"];

function hasSession(req: NextRequest) {
  try {
    return readSessionToken(req.cookies.get(SESSION_COOKIE)?.value) !== null;
  } catch (err) {
    // Falta una variable de entorno: nadie entra, y el detalle queda en el log.
    console.error("[proxy] configuración inválida", err);
    return false;
  }
}

/** Todo pide sesión salvo la pantalla de login: una ruta nueva nace protegida. */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC_PATHS.includes(pathname) || hasSession(req)) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Tu sesión venció. Volvé a entrar." }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", req.url));
}

// Los archivos estáticos (CSS, JS, íconos) quedan afuera: la pantalla de login los necesita.
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.svg$).*)"] };
