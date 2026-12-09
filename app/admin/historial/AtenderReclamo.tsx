"use client";

import { useState } from "react";
import { resolverReclamo } from "../actions";

export default function AtenderReclamo({
  orderId,
  orderNumber,
  customerPhone,
  reason,
}: {
  orderId: string;
  orderNumber: string;
  customerPhone: string | null;
  reason: string;
}) {
  const [resolution, setResolution] = useState("");
  const [phoneInput, setPhoneInput] = useState(customerPhone || "");
  const digits = phoneInput.replace(/\D/g, "");
  const phone =
    digits.length === 9
      ? `51${digits}`
      : digits.length === 11 && digits.startsWith("51")
        ? digits
        : "";
  const whatsappMessage =
    `Hola, te contactamos por tu reclamo del pedido ${orderNumber}.\n\n` +
    `Tu reclamo: ${reason}\n\n` +
    `Solución acordada: ${resolution.trim()}`;
  const whatsappUrl =
    phone.length >= 9 && resolution.trim().length >= 3
      ? `https://wa.me/${phone}?text=${encodeURIComponent(whatsappMessage)}`
      : null;

  return (
    <div style={{ marginTop: 10 }}>
      <form action={resolverReclamo}>
        <input type="hidden" name="order_id" value={orderId} />
        {!customerPhone && (
          <input
            type="tel"
            value={phoneInput}
            onChange={(event) => setPhoneInput(event.target.value)}
            placeholder="Teléfono del cliente"
            aria-label={`Teléfono del cliente ${orderNumber}`}
            style={{ width: "100%", boxSizing: "border-box", marginBottom: 6 }}
          />
        )}
        <textarea
          name="resolution"
          value={resolution}
          onChange={(event) => setResolution(event.target.value)}
          placeholder="Registra la solución acordada con el cliente"
          minLength={3}
          maxLength={2000}
          required
          rows={3}
          aria-label={`Solución del reclamo ${orderNumber}`}
          style={{ width: "100%", boxSizing: "border-box", marginBottom: 6 }}
        />
        {whatsappUrl ? (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="admin-action-button"
            style={{ display: "inline-block", marginRight: 8 }}
          >
            ABRIR WHATSAPP Y AVISAR
          </a>
        ) : (
          <p style={{ fontSize: 12 }}>
            Falta un teléfono válido del cliente o la solución acordada.
          </p>
        )}
        <button type="submit" className="admin-action-button">
          MARCAR ATENDIDO
        </button>
      </form>
    </div>
  );
}
