"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent, type ReactNode } from "react";

export default function NuevoProductoForm({ children }: { children: ReactNode }) {
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const form = event.currentTarget;
    const body = new FormData(form);
    submitting.current = true;
    setPending(true);
    setError("");

    try {
      const response = await fetch(form.action, { method: "POST", body, redirect: "manual" });
      if (response.type === "opaqueredirect") {
        setError("Tu sesión ya no tiene acceso. Vuelve a iniciar sesión en otra pestaña e inténtalo de nuevo.");
        return;
      }
      if (response.status === 413) {
        setError("Las imágenes exceden el tamaño de envío. Reduce su tamaño e inténtalo de nuevo.");
        return;
      }
      if (!response.headers.get("content-type")?.includes("application/json")) {
        setError("No se pudo confirmar el guardado. Busca el código en el panel antes de volver a enviarlo.");
        return;
      }
      const result = await response.json();
      if (!response.ok || result.saved !== true) {
        setError(result.message || "No se pudo guardar el producto.");
        return;
      }
      window.location.assign("/admin");
    } catch {
      setError("Se interrumpió la conexión. Busca el código en el panel antes de volver a enviarlo.");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <form action="/admin/nuevo/guardar" method="post" encType="multipart/form-data"
      className="admin-product-form" onSubmit={save}>
      {children}
      {error && <p role="alert">{error}</p>}
      <div className="admin-form-actions">
        <Link href="/admin" className="admin-cancel-button">CANCELAR</Link>
        <button type="submit" className="admin-save-button" disabled={pending}>
          {pending ? "GUARDANDO…" : "GUARDAR PRODUCTO →"}
        </button>
      </div>
    </form>
  );
}
