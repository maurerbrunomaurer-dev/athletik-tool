// proxy.ts läuft vor jeder Anfrage (früher hieß das in Next.js "Middleware").
// Aufgaben: die Supabase-Sitzung frisch halten und nicht eingeloggte
// Besucher auf /login umleiten.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Seiten, die man auch ohne Login sehen darf
const PUBLIC_PATHS = ["/login", "/auth"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        // Erneuerte Login-Cookies an Anfrage UND Antwort weitergeben
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  // Prüft das Login-Token (und erneuert es bei Bedarf)
  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims);

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path.startsWith(p));

  // Login-Link gelandet, aber nicht auf /auth/callback? (passiert, wenn Supabase die
  // Rückleite-Adresse nicht kennt und auf die Startseite schickt) → Code trotzdem einlösen
  if (!isLoggedIn && request.nextUrl.searchParams.has("code") && path !== "/auth/callback") {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    return NextResponse.redirect(url);
  }

  // Schnittstellen (/api/…) antworten ohne Login mit einem Fehler statt einer Umleitung
  if (!isLoggedIn && path.startsWith("/api/")) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }

  if (!isLoggedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (isLoggedIn && path === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return response;
}

// Für Bilder, Icons und Next.js-interne Dateien muss der Proxy nicht laufen
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|manifest.webmanifest|icon|apple-icon|.*\\.(?:png|svg|ico|jpg|webp)$).*)",
  ],
};
