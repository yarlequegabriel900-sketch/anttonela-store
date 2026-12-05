
"use client";

import { useEffect, useState } from "react";

type ResultadoStock = {
  codigo: string;
  estado: "disponible" | "no_encontrado" | "error";
  unidades: number;
};


export default function StockERP({
  codigoInicial = "",
}: {
  codigoInicial?: string;
}) {
  const [codigo, setCodigo] = useState(codigoInicial);

  const [resultado, setResultado] =
    useState<ResultadoStock | null>(null);

  const texto = codigo.trim().toUpperCase();

  const codigoNormalizado = /^\d{1,4}$/.test(texto)
    ? "A" + texto.padStart(4, "0")
    : texto;

  const codigoValido = /^A\d{4}$/.test(codigoNormalizado);

  useEffect(() => {
    if (!codigoValido) return;

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/erp-stock?codes=${encodeURIComponent(codigoNormalizado)}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          throw new Error("Error consultando ERP");
        }

        const data = await response.json();
        const item = data.items?.[codigoNormalizado];

        if (controller.signal.aborted) return;

        if (!item) {
          throw new Error("Respuesta inválida");
        }

        setResultado({
          codigo: codigoNormalizado,
          estado: item.found
            ? "disponible"
            : "no_encontrado",
          unidades: item.units,
        });

      } catch {
        if (controller.signal.aborted) return;

        setResultado({
          codigo: codigoNormalizado,
          estado: "error",
          unidades: 0,
        });
      }
    }, 500);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
}, [codigo, codigoNormalizado, codigoValido]);
  let mensaje = "Ingrese el código del producto";
  let color = "#64748b";

  if (codigoValido) {
    if (resultado?.codigo !== codigoNormalizado) {
      mensaje = "Consultando stock del ERP...";

    } else if (resultado.estado === "error") {
      mensaje = "No se pudo consultar el ERP";
      color = "#b91c1c";

    } else if (resultado.estado === "no_encontrado") {
      mensaje = "Stock no verificable";
      color = "#b45309";

    } else {
      mensaje = `${resultado.unidades} unidades disponibles`;
      color = resultado.unidades > 0
        ? "#15803d"
        : "#b91c1c";
    }
  }

  return (
    <>
      <label>
        <span>CÓDIGO</span>
        <input
          type="text"
          name="code"
          value={codigo}
          onChange={(e) => {
            setCodigo(e.target.value);
            setResultado(null);
          }}
          placeholder="Ejemplo: A0513"
          required
        />
      </label>

      <label>
        <span>STOCK ONLINE DEL ERP</span>

        <div
          aria-live="polite"
          style={{
            padding: "14px",
            border: "1px solid #d8c8b8",
            borderRadius: "8px",
            backgroundColor: "#f8fafc",
            color,
            fontWeight: 600,
          }}
        >
          {mensaje}
        </div>

        <small style={{ color: "#64748b" }}>
          Entradas!T — Consulta automática
        </small>
      </label>
    </>
  );
}
