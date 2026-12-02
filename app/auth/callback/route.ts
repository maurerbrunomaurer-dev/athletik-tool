// Hierher führt der Link aus der Login-E-Mail.
// Der Link enthält einen einmaligen "code", den wir gegen eine Sitzung tauschen.
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  // Link ungültig, abgelaufen oder in einem anderen Browser geöffnet
  return NextResponse.redirect(new URL("/login?fehler=link", request.url));
}
