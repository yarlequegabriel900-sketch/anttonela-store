
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/utils/client";
import StoreHeader from "../StoreHeader";
import StoreFooter from "../StoreFooter";

type CustomerProfile = {
  id: string;
  full_name: string;
  phone: string;
  dni: string | null;
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "14px 16px",
  border: "1px solid var(--store-dark-border)",
  borderRadius: 4,
  background: "#281f37",
  color: "var(--store-on-dark)",
  fontSize: 15,
  boxSizing: "border-box",
};

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: 1,
  marginBottom: 9,
  color: "var(--store-muted-on-dark)",
};

export default function MiCuentaPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [dni, setDni] = useState("");

  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function cargarPerfil() {
      try {
        const supabase = createClient();

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (!active) return;

        if (authError || !user) {
          window.location.replace("/login");
          return;
        }

        setEmail(user.email ?? "");

        const metadataName = user.user_metadata?.full_name;

        if (
          typeof metadataName === "string" &&
          metadataName.trim()
        ) {
          setFullName(metadataName.trim());
        }

        const { data, error } = await supabase.rpc(
          "get_my_customer_profile"
        );

        if (!active) return;

        if (error) {
          console.error("Error consultando perfil:", error);

          setErrorMessage(
            "No se pudo cargar tu perfil. Actualiza la página antes de guardar."
          );
          return;
        }

        const profile = data as CustomerProfile | null;

        if (profile) {
          setFullName(profile.full_name ?? "");
          setPhone(profile.phone ?? "");
          setDni(profile.dni ?? "");
        }
      } catch (error) {
        console.error("Error cargando cuenta:", error);

        if (active) {
          setErrorMessage(
            "No se pudo conectar con Supabase. Intenta nuevamente."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void cargarPerfil();

    return () => {
      active = false;
    };
  }, []);

  async function guardarPerfil(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving || loading) return;

    setMessage("");
    setErrorMessage("");

    const name = fullName.trim();
    const number = phone.trim();
    const document = dni.trim();

    if (name.length < 2 || name.length > 150) {
      setErrorMessage(
        "Ingresa un nombre válido de 2 a 150 caracteres."
      );
      return;
    }

    if (!/^[0-9]{9,15}$/.test(number)) {
      setErrorMessage(
        "El teléfono debe tener entre 9 y 15 dígitos."
      );
      return;
    }

    if (document && !/^[0-9]{8}$/.test(document)) {
      setErrorMessage(
        "El DNI debe contener exactamente 8 dígitos."
      );
      return;
    }

    setSaving(true);

    try {
      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setErrorMessage(
          "Tu sesión terminó. Inicia sesión nuevamente."
        );
        return;
      }

      const { data, error } = await supabase.rpc(
        "save_my_customer_profile",
        {
          p_full_name: name,
          p_phone: number,
          p_dni: document || null,
        }
      );

      if (error) {
        console.error("Error guardando perfil:", error);

        if (error.code === "23505") {
          setErrorMessage(
            "Este teléfono ya está registrado en otra cuenta."
          );
        } else {
          setErrorMessage(
            error.message ||
              "No se pudo guardar el perfil."
          );
        }

        return;
      }

      const profile = data as CustomerProfile | null;

      if (!profile) {
        setErrorMessage(
          "No se recibió la confirmación del guardado."
        );
        return;
      }

      setFullName(profile.full_name);
      setPhone(profile.phone);
      setDni(profile.dni ?? "");

      setMessage(
        "Tus datos se guardaron correctamente."
      );
    } catch (error) {
      console.error("Error guardando datos:", error);

      setErrorMessage(
        "No se pudo conectar con Supabase."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
    <StoreHeader />
    <main
      style={{
        minHeight: "100vh",
        background: "var(--store-backdrop)",
        color: "var(--store-on-dark)",
        padding: "32px 18px 80px",
      }}
    >
      <section className="store-account-panel store-account-dark"
        style={{
          maxWidth: 760,
          margin: "0 auto",
        }}
      >
        <Link
          href="/mis-pedidos"
          style={{
            color: "var(--store-on-dark)",
            textDecoration: "none",
            fontWeight: 700,
          }}
        >
          ← VOLVER A MIS PEDIDOS
        </Link>

        <p
          style={{
            marginTop: 45,
            fontSize: 12,
            letterSpacing: 3,
            color: "#e6bc9d",
          }}
        >
          PRENDAS ANTTONELA
        </p>

        <h1
          style={{
            fontFamily: "Georgia, serif",
            fontSize: "clamp(36px, 8vw, 52px)",
            margin: "12px 0",
          }}
        >
          Mi cuenta
        </h1>

        <p
          style={{
            color: "var(--store-muted-on-dark)",
            lineHeight: 1.7,
            marginBottom: 30,
          }}
        >
          Guarda tus datos personales para no tener que
          escribirlos cada vez que solicites una cotización.
        </p>

        {loading ? (
          <p>Cargando tu perfil...</p>
        ) : (
          <div
            style={{
              background: "#281f37",
              border: "1px solid var(--store-dark-border)",
              padding: "28px 24px",
            }}
          >
            <p
              style={{
                fontSize: 12,
                letterSpacing: 2,
                color: "#e6bc9d",
                marginTop: 0,
              }}
            >
              MIS DATOS PERSONALES
            </p>

            <div
              style={{
                padding: 16,
                background: "#211a30",
                marginBottom: 28,
              }}
            >
              <p
                style={{
                  margin: "0 0 5px",
                  fontSize: 12,
                  color: "var(--store-muted-on-dark)",
                }}
              >
                CORREO DE MI CUENTA
              </p>

              <p
                style={{
                  margin: 0,
                  fontWeight: 600,
                  overflowWrap: "anywhere",
                }}
              >
                {email}
              </p>
            </div>

            <form
              onSubmit={(event) => {
                void guardarPerfil(event);
              }}
            >
              <div style={{ marginBottom: 23 }}>
                <label
                  htmlFor="customer-name"
                  style={labelStyle}
                >
                  NOMBRE Y APELLIDOS
                </label>

                <input
                  id="customer-name"
                  type="text"
                  value={fullName}
                  onChange={(event) =>
                    setFullName(event.target.value)
                  }
                  maxLength={150}
                  autoComplete="name"
                  required
                  style={inputStyle}
                  placeholder="Nombre completo"
                />
              </div>

              <div style={{ marginBottom: 23 }}>
                <label
                  htmlFor="customer-dni"
                  style={labelStyle}
                >
                  DNI
                </label>

                <input
                  id="customer-dni"
                  type="text"
                  inputMode="numeric"
                  value={dni}
                  onChange={(event) =>
                    setDni(
                      event.target.value
                        .replace(/\D/g, "")
                        .slice(0, 8)
                    )
                  }
                  maxLength={8}
                  style={inputStyle}
                  placeholder="8 dígitos"
                />
              </div>

              <div style={{ marginBottom: 26 }}>
                <label
                  htmlFor="customer-phone"
                  style={labelStyle}
                >
                  TELÉFONO DE CONTACTO
                </label>

                <input
                  id="customer-phone"
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(event) =>
                    setPhone(
                      event.target.value
                        .replace(/\D/g, "")
                        .slice(0, 15)
                    )
                  }
                  minLength={9}
                  maxLength={15}
                  autoComplete="tel"
                  required
                  style={inputStyle}
                  placeholder="Ej. 987654321"
                />
              </div>

              {errorMessage && (
                <p
                  role="alert"
                  style={{
                    padding: 14,
                    background: "#462936",
                    color: "#ffc1b4",
                    lineHeight: 1.5,
                  }}
                >
                  {errorMessage}
                </p>
              )}

              {message && (
                <p
                  role="status"
                  style={{
                    padding: 14,
                    background: "#20372f",
                    color: "#a7e2be",
                    lineHeight: 1.5,
                  }}
                >
                  {message}
                </p>
              )}

              <button
                type="submit"
                disabled={
                  saving ||
                  Boolean(errorMessage && !email)
                }
                style={{
                  width: "100%",
                  padding: 17,
                  border: "none",
                  background: "#713456",
                  color: "#ffffff",
                  fontWeight: 700,
                  fontSize: 14,
                  cursor: saving ? "wait" : "pointer",
                  opacity: saving ? 0.65 : 1,
                }}
              >
                {saving
                  ? "GUARDANDO..."
                  : "GUARDAR MIS DATOS"}
              </button>
            </form>
          </div>
        )}

        <p
          style={{
            fontSize: 13,
            color: "var(--store-muted-on-dark)",
            lineHeight: 1.7,
            marginTop: 25,
          }}
        >
          Tus datos se utilizarán para facilitar futuras
          cotizaciones. Podrás modificarlos antes de cada
          pedido.
        </p>
      </section>
    </main>
    <StoreFooter />
    </>
  );
}
