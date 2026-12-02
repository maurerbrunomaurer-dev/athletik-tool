"use client";
// Login in zwei Schritten (wie im Dashboard-Projekt):
// 1. E-Mail eingeben → Supabase schickt eine Mail mit Link und Code
// 2. Entweder den Link antippen ODER den Code hier eingeben.
// Der Code hilft auf dem iPhone: Der Link öffnet sich sonst in Safari statt in der App.
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// Verständliche Meldung statt "hat nicht geklappt"
function loginError(error: { status?: number; code?: string; message?: string }) {
  if (error.status === 429 || /rate limit|security purposes/i.test(error.message ?? "")) {
    return "Zu viele Login-Mails in kurzer Zeit. Supabase verschickt ohne eigenen Mailserver nur wenige pro Stunde – bitte später nochmal versuchen. Eine schon erhaltene Mail kannst du weiter benutzen.";
  }
  if (error.code === "otp_disabled" || /signups not allowed|user not found/i.test(error.message ?? "")) {
    return "Für diese E-Mail-Adresse gibt es keinen Zugang.";
  }
  return "Das hat nicht geklappt. Stimmt die E-Mail-Adresse?";
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    searchParams.get("fehler") === "link"
      ? "Der Link hat nicht funktioniert. Öffne ihn auf demselben Gerät und im selben Browser, in dem du ihn angefordert hast – oder fordere einen neuen an."
      : null,
  );

  async function requestEmail(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithOtp({
      email,
      options: {
        // Nur bestehende Nutzer dürfen sich anmelden (keine fremden Konten)
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    setBusy(false);
    if (error) {
      setError(loginError(error));
      return;
    }
    setStep("code");
  }

  async function verifyCode(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.verifyOtp({ email, token: code.trim(), type: "email" });
    setBusy(false);
    if (error) {
      setError("Der Code ist falsch oder abgelaufen.");
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <>
      {step === "email" ? (
        <form onSubmit={requestEmail} className="form">
          <input type="email" required autoComplete="email" placeholder="E-Mail-Adresse" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button type="submit" disabled={busy} className="btn pri">
            {busy ? "Wird gesendet …" : "Login-Mail senden"}
          </button>
        </form>
      ) : (
        <form onSubmit={verifyCode} className="form">
          <p>
            Mail an <b>{email}</b> ist unterwegs. Tippe auf den Link in der Mail. Steht ein Code darin, kannst du ihn auch hier eingeben:
          </p>
          <input type="text" required inputMode="numeric" autoComplete="one-time-code" placeholder="Code" value={code} onChange={(e) => setCode(e.target.value)} style={{ letterSpacing: ".2em" }} />
          <button type="submit" disabled={busy} className="btn pri">
            {busy ? "Wird geprüft …" : "Anmelden"}
          </button>
          <button type="button" className="linkbtn" onClick={() => setStep("email")}>
            Andere E-Mail-Adresse
          </button>
        </form>
      )}
      {error && <p className="err">{error}</p>}
    </>
  );
}
