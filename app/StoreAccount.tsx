"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { createClient } from "@/utils/client";
import styles from "./page.module.css";

export default function StoreAccount() {
  const panelId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  useEffect(() => {
    const client = createClient();
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session));
    });
    return () => subscription.unsubscribe();
  }, []);

  async function signOut() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const { error: signOutError } = await createClient().auth.signOut({ scope: "local" });
      if (signOutError) throw signOutError;
      window.location.reload();
    } catch {
      setError("No se pudo cerrar la sesión. Intenta nuevamente.");
      setBusy(false);
      submitting.current = false;
    }
  }

  const icon = <span className={styles.accountIcon} aria-hidden="true" />;

  if (!signedIn) {
    return <Link href="/login" className={styles.accountTrigger} aria-label="Iniciar sesión" title="Iniciar sesión">{icon}</Link>;
  }

  return (
    <div className={styles.accountMenu}>
      <button type="button" className={styles.accountTrigger} popoverTarget={panelId}
        onClick={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          if (!panel.current) return;
          panel.current.style.top = bounds.bottom + 6 + "px";
          panel.current.style.right = Math.max(12, document.documentElement.clientWidth - bounds.right) + "px";
        }}
        aria-label="Opciones de mi cuenta" title="Mi cuenta">{icon}</button>
      <div ref={panel} id={panelId} popover="auto" className={styles.accountPopover}>
        <Link href="/mi-cuenta">Mi cuenta</Link>
        <button type="button" onClick={signOut} disabled={busy}>
          {busy ? "Cerrando sesión…" : "Cerrar sesión"}
        </button>
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  );
}
