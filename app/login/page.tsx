
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/client";

export default function LoginClientesPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function iniciarSesion(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const supabase = createClient();

      const { error: authError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (authError) {
        setError("No se pudo iniciar sesión. Revisa tus datos.");
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setError("Ocurrió un error de conexión.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "var(--store-backdrop)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
        color: "#30231c",
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: 420,
          background: "var(--store-panel)",
          padding: "42px 30px",
          border: "1px solid #e5dbd2",
        }}
      >
        <p
          style={{
            textAlign: "center",
            letterSpacing: 3,
            fontSize: 12,
            color: "#a88858",
          }}
        >
          PRENDAS ANTTONELA
        </p>

        <h1
          style={{
            textAlign: "center",
            fontFamily: "Georgia, serif",
            fontSize: 36,
          }}
        >
          Bienvenido
        </h1>

        <p
          style={{
            textAlign: "center",
            color: "#786b61",
            lineHeight: 1.6,
          }}
        >
          Ingresa a tu cuenta para consultar tus pedidos.
        </p>

        <form
          onSubmit={iniciarSesion}
          style={{
            display: "grid",
            gap: 18,
            marginTop: 32,
          }}
        >
          <label>
            Correo electrónico
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{
                width: "100%",
                padding: 14,
                marginTop: 8,
                border: "1px solid #d9cfc5",
                boxSizing: "border-box",
              }}
            />
          </label>

          <label>
            Contraseña
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{
                width: "100%",
                padding: 14,
                marginTop: 8,
                border: "1px solid #d9cfc5",
                boxSizing: "border-box",
              }}
            />
          </label>

          {error && (
            <p role="alert" style={{ color: "#b3261e" }}>
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              background: "#30231c",
              color: "white",
              padding: 16,
              border: 0,
              cursor: loading ? "wait" : "pointer",
              fontWeight: 700,
            }}
          >
            {loading ? "INGRESANDO..." : "INICIAR SESIÓN"}
          </button>
        </form>

        <p style={{ textAlign: "center", marginTop: 28 }}>
          ¿No tienes una cuenta?{" "}
          <Link href="/registro">Registrarse</Link>
        </p>

        <p style={{ textAlign: "center", marginTop: 22 }}>
          <Link href="/">Continuar como invitado</Link>
        </p>
      </section>
    </main>
  );
}
