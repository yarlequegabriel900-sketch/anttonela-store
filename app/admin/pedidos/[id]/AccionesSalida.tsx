"use client";

import { useState, type FormEvent } from "react";
import { eliminarSalidaWeb, guardarSalidaWeb } from "./salidas-actions";

export default function AccionesSalida({ id, numero }: { id: string; numero?: string }) {
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState("");

  async function generarFicha(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (guardando) return;

    const pestaña = window.open("about:blank", "_blank");
    if (!pestaña) {
      setMensaje("Permite que esta página abra una pestaña nueva y vuelve a pulsar Generar ficha.");
      return;
    }
    pestaña.opener = null;
    pestaña.document.title = "Generando ficha";
    pestaña.document.body.textContent = "Guardando ficha en Salidas Web…";
    const datos = new FormData(event.currentTarget);
    setGuardando(true);
    setMensaje("");
    try {
      const destino = await guardarSalidaWeb(id, datos);
      if (!pestaña.closed) pestaña.location.replace(destino);
      else setMensaje("La pestaña se cerró. Usa Vista previa para consultar la ficha.");
    } catch {
      if (!pestaña.closed) pestaña.location.replace(`/admin/pedidos/${id}?salida=error`);
      setMensaje("No se pudo abrir la ficha. Puedes volver a intentarlo.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
      <form onSubmit={generarFicha}>
        <label><input type="checkbox" name="prueba" /> Ficha de prueba</label>{" "}
        <button className="admin-action-button" disabled={guardando}>{guardando ? "Generando…" : "Generar ficha"}</button>
      </form>
      {mensaje && <p role="status">{mensaje}</p>}
      {numero && <form
        action={eliminarSalidaWeb.bind(null, id)}
        onSubmit={(event) => {
          if (!window.confirm(`¿Eliminar de Salidas Web la ficha de prueba ${numero}?`)) {
            event.preventDefault();
          }
        }}
      >
        <button className="admin-action-button">Eliminar ficha de prueba</button>
      </form>}
    </>
  );
}