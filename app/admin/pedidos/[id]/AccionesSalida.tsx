"use client";

import { eliminarSalidaWeb, guardarSalidaWeb } from "./salidas-actions";

export default function AccionesSalida({ id, numero }: { id: string; numero?: string }) {
  return (
    <>
      <form action={guardarSalidaWeb.bind(null, id)}>
        <label><input type="checkbox" name="prueba" /> Ficha de prueba</label>{" "}
        <button className="admin-action-button">Generar ficha</button>
      </form>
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