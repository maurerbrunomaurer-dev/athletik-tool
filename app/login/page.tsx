import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Anmelden – Übungsbibliothek" };

export default function LoginPage() {
  return (
    <main className="login">
      <div>
        <h1>Übungsbibliothek</h1>
        <p>Du bekommst eine E-Mail mit einem Login-Link.</p>
        {/* Das Formular liest die URL (?fehler=…), daher in einer Suspense-Grenze */}
        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
