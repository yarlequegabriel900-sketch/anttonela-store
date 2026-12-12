
"use client";

import { useState } from "react";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";

export default function RegistroClientesPage() {
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmar, setConfirmar] = useState("");

  const [mensaje, setMensaje] = useState("");
  const [registrando, setRegistrando] = useState(false);
  const [exito, setExito] = useState(false);

  async function registrar(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (registrando) return;

    setMensaje("");
    setExito(false);

    const nombreLimpio = nombre.trim();
    const emailLimpio = email.trim().toLowerCase();

    if (!nombreLimpio) {
      setMensaje("Ingresa tu nombre completo.");
      return;
    }

    if (!emailLimpio) {
      setMensaje("Ingresa tu correo electrónico.");
      return;
    }

    if (password !== confirmar) {
      setMensaje("Las contraseñas no coinciden.");
      return;
    }

    if (password.length < 8) {
      setMensaje("La contraseña debe tener al menos 8 caracteres.");
      return;
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      setMensaje("La configuración de registro no está disponible.");
      return;
    }

    setRegistrando(true);

    try {
      const supabase = createBrowserClient(
        supabaseUrl,
        supabaseKey
      );

      const { data, error } = await supabase.auth.signUp({
        email: emailLimpio,
        password,
        options: {
          data: {
            full_name: nombreLimpio,
          },
        },
      });

      if (error) {
        if (
          error.message.toLowerCase().includes("signups not allowed") ||
          error.message.toLowerCase().includes("signup is disabled")
        ) {
          setMensaje(
            "El registro de cuentas todavía no está habilitado."
          );
        } else {
          setMensaje(
            "No se pudo completar el registro. Verifica tus datos o inténtalo nuevamente."
          );
        }
        return;
      }

      if (!data.user) {
        setMensaje(
          "No se pudo confirmar la solicitud de registro."
        );
        return;
      }

      setExito(true);

      if (data.session) {
        setMensaje(
          "Tu cuenta se creó correctamente. Ya puedes iniciar sesión."
        );
      } else {
        setMensaje(
          "Revisa tu correo electrónico para confirmar tu cuenta. Después podrás iniciar sesión."
        );
      }

      setPassword("");
      setConfirmar("");
    } catch {
      setMensaje(
        "No se pudo conectar con el servicio de registro. Inténtalo nuevamente."
      );
    } finally {
      setRegistrando(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "var(--store-backdrop)",
        color: "#30231c",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        padding: 20,
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: 440,
          padding: 30,
          background: "var(--store-panel)",
          border: "1px solid #e5dbd2",
        }}
      >
        <p
          style={{
            textAlign: "center",
            letterSpacing: 3,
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
          Crear cuenta
        </h1>

        <form
          onSubmit={registrar}
          style={{ display: "grid", gap: 16 }}
        >
          <label>
            Nombre completo
            <input
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              autoComplete="name"
              disabled={registrando || exito}
              style={inputStyle}
            />
          </label>

          <label>
            Correo electrónico
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              disabled={registrando || exito}
              style={inputStyle}
            />
          </label>

          <label>
            Contraseña
            <input
              required
              type="password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              disabled={registrando || exito}
              style={inputStyle}
            />
          </label>

          <label>
            Confirmar contraseña
            <input
              required
              type="password"
              minLength={8}
              value={confirmar}
              onChange={(e) => setConfirmar(e.target.value)}
              autoComplete="new-password"
              disabled={registrando || exito}
              style={inputStyle}
            />
          </label>

          {mensaje && (
            <p
              role="status"
              style={{
                color: exito ? "#326947" : "#8b4428",
                lineHeight: 1.5,
              }}
            >
              {mensaje}
            </p>
          )}

          {!exito && (
            <button
              type="submit"
              disabled={registrando}
              style={{
                padding: 16,
                background: "#30231c",
                color: "#ffffff",
                border: 0,
                fontWeight: 700,
                cursor: registrando ? "wait" : "pointer",
                opacity: registrando ? 0.65 : 1,
              }}
            >
              {registrando ? "REGISTRANDO..." : "CREAR CUENTA"}
            </button>
          )}
        </form>
        <p>Consulta cómo usamos tus datos en la <Link href="/politica-de-privacidad">Política de Privacidad</Link>.</p>

        <p style={{ textAlign: "center", marginTop: 24 }}>
          ¿Ya tienes cuenta?{" "}
          <Link href="/login">Iniciar sesión</Link>
        </p>
      </section>
    </main>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: 13,
  marginTop: 8,
  border: "1px solid #d9cfc5",
  boxSizing: "border-box",
};
