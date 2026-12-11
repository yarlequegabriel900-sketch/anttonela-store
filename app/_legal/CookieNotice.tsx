"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "./cookie-notice.module.css";

import { cartMetricKey, preferenceChanged, preferenceKey } from "@/utils/store-metric-preference";
const openPreferencesEvent = "anttonela:open-cookie-preferences";

export function CookiePreferencesButton() {
  return (
    <button
      type="button"
      className={styles.preferences}
      onClick={() => window.dispatchEvent(new Event(openPreferencesEvent))}
    >
      Cambiar preferencias de cookies
    </button>
  );
}

export default function CookieNotice() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let preference: string | null = null;
    try {
      preference = window.localStorage.getItem(preferenceKey);
    } catch {
      // The notice still works for this visit if storage is unavailable.
    }
    setVisible(preference !== "accepted" && preference !== "rejected");

    const open = () => setVisible(true);
    window.addEventListener(openPreferencesEvent, open);
    return () => window.removeEventListener(openPreferencesEvent, open);
  }, []);

  function savePreference(preference: "accepted" | "rejected") {
    try {
      window.localStorage.setItem(preferenceKey, preference);
      if (preference === "rejected") window.sessionStorage.removeItem(cartMetricKey);
      window.dispatchEvent(new Event(preferenceChanged));
    } catch {
      // Close the notice even when the browser blocks storage.
    }
    setVisible(false);
  }

  if (
    !visible ||
    !pathname ||
    /^\/(?:admin|api)(?:\/|$)/.test(pathname) ||
    pathname.startsWith("/prueba-")
  ) {
    return null;
  }

  return (
    <aside className={styles.notice} aria-labelledby="cookie-notice-title">
      <h2 id="cookie-notice-title">Preferencias de cookies</h2>
      <p>
        Usamos cookies y almacenamiento del navegador para mantener tu sesión,
        tu carrito y tus pedidos guardados. Si aceptas la medición opcional, contamos
        cuántos carritos se abren y llegan a una cotización.
      </p>
      <Link href="/politica-de-cookies">Ver Política de Cookies</Link>
      <div className={styles.actions}>
        <button type="button" onClick={() => savePreference("rejected")}>
          Rechazar opcionales
        </button>
        <button type="button" onClick={() => savePreference("accepted")}>
          Aceptar opcionales
        </button>
      </div>
    </aside>
  );
}
