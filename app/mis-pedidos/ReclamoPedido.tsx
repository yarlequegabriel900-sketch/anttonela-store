"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/utils/client";

export default function ReclamoPedido({
  orderId,
  status,
}: {
  orderId: string;
  status: string;
}) {
  const [reason, setReason] = useState("");
  const [contactConsent, setContactConsent] = useState(false);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [loadingClaim, setLoadingClaim] = useState(true);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    supabase
      .rpc("anttonela_consultar_reclamo_cuenta", {
        p_order_id: orderId,
      })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setMessage("No se pudo consultar el reclamo. Actualiza la página.");
        } else if (data?.reason) {
          setSubmitted(true);
          setReason(data.reason);
          setMessage(
            data.resolved_at
              ? `Tu reclamo fue atendido por el asesor.${data.resolution ? ` Solución: ${data.resolution}` : ""}`
              : "Tu reclamo está registrado y pendiente de atención."
          );
        }
        setLoadingClaim(false);
      });

    return () => {
      active = false;
    };
  }, [orderId]);

  if (status !== "shipped") return null;

  async function submitClaim(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setMessage("");

    const supabase = createClient();
    const { error } = await supabase.rpc("anttonela_presentar_reclamo_cuenta", {
      p_order_id: orderId,
      p_reason: reason,
      p_category: null,
      p_contact_consent: contactConsent,
    });

    setSending(false);
    if (error) {
      setMessage(
        error.message.includes("ya tiene un reclamo")
          ? "Este pedido ya tiene un reclamo registrado. Contacta a tu asesor para consultar su estado."
          : "No se pudo registrar el reclamo. Verifica que el pedido esté enviado e inténtalo nuevamente."
      );
      return;
    }

    setSubmitted(true);
    setMessage("Reclamo enviado. Tu asesor lo revisará desde el historial del pedido.");
  }

  return (
    <section style={{ marginTop: 18, borderTop: "1px solid var(--store-dark-border)", paddingTop: 14 }}>
      <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>¿Tienes un inconveniente?</h3>
      {loadingClaim ? (
        <p>Consultando el estado del reclamo…</p>
      ) : submitted ? (
        <p role="status">{message}</p>
      ) : (
        <form onSubmit={submitClaim}>
          <label htmlFor={`claim-${orderId}`}>Cuéntanos qué ocurrió</label>
          <textarea
            id={`claim-${orderId}`}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            minLength={3}
            maxLength={2000}
            required
            rows={3}
            style={{ display: "block", width: "100%", margin: "8px 0", boxSizing: "border-box" }}
          />
          <label
            style={{
              display: "flex",
              gap: 8,
              alignItems: "flex-start",
              margin: "10px 0 14px",
              fontSize: 13,
            }}
          >
            <input
              type="checkbox"
              checked={contactConsent}
              onChange={(event) => setContactConsent(event.target.checked)}
              required
              style={{ marginTop: 3 }}
            />
            <span>
              Autorizo que el asesor use el celular que registré en este pedido
              para contactarme por llamada o WhatsApp y gestionar este reclamo.
              Este permiso no incluye publicidad.
            </span>
          </label>
          <button
            type="submit"
            disabled={sending}
            style={{
              border: "1px solid #a88858",
              background: "#713456",
              color: "#fff",
              padding: "12px 18px",
              fontWeight: 700,
              cursor: sending ? "wait" : "pointer",
            }}
          >
            {sending ? "ENVIANDO…" : "ENVIAR RECLAMO"}
          </button>
          {message && <p role="alert">{message}</p>}
        </form>
      )}
    </section>
  );
}
