import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Rutas que se pueden ver sin sesión.
const PUBLICAS = ["/login", "/primer-ingreso"];
const CRONS = ["/api/mantener-activo", "/api/recordatorios", "/api/recuerdos/vispera", "/api/recuerdos/reunion"];

// Refresca la sesión de Supabase y envía a /login a quien no haya iniciado sesión.
// La autorización real por rol se verifica en el servidor (lib/auth.ts) y en la base de datos (RLS).
export async function proxy(request: NextRequest) {
  // Los cron de Vercel no tienen sesión; cada ruta se protege con CRON_SECRET.
  // Toda ruta nueva de `vercel.json` debe agregarse aquí, o se redirige a /login y nunca se ejecuta.
  if (CRONS.includes(request.nextUrl.pathname)) return NextResponse.next();

  let respuesta = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(lista) {
          lista.forEach(({ name, value }) => request.cookies.set(name, value));
          respuesta = NextResponse.next({ request });
          lista.forEach(({ name, value, options }) => respuesta.cookies.set(name, value, options));
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const esPublica = PUBLICAS.includes(request.nextUrl.pathname);

  if (!user && !esPublica) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (user && esPublica) {
    return NextResponse.redirect(new URL("/elegir-panel", request.url));
  }
  return respuesta;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
