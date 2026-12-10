"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/client";
import { MINIMO_POR_CODIGO, subtotalMayorista } from "@/utils/pricing";

type Linea = { code: string; name: string; quantity: number };
type ProductoCarrito = Linea & {
  id: string;
  image_url: string | null;
  price_dozen: number;
  stock_units: number;
};

export default function VolverACotizar({ items }: { items: Linea[] }) {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState<{ productos: ProductoCarrito[]; avisos: string[] } | null>(null);

  async function consultar() {
    setCargando(true);
    setError("");
    setRevision(null);
    try {
      const cantidades = new Map<string, number>();
      const avisos: string[] = [];
      for (const item of items) {
        const code = item.code.trim().toUpperCase();
        if (!/^A\d{4}$/.test(code) || !Number.isSafeInteger(item.quantity) || item.quantity < 1) {
          avisos.push(item.name + ": no se pudo recuperar esta línea.");
          continue;
        }
        cantidades.set(code, (cantidades.get(code) ?? 0) + item.quantity);
      }
      const codigos = [...cantidades.keys()];
      const productos: ProductoCarrito[] = [];
      const supabase = createClient();
      for (let i = 0; i < codigos.length; i += 100) {
        const lote = codigos.slice(i, i + 100);
        const { data, error } = await supabase.from("products")
          .select("id, code, name, price_dozen, product_images(image_url)")
          .eq("status", "published").in("code", lote)
          .order("sort_order", { referencedTable: "product_images" })
          .limit(1, { referencedTable: "product_images" });
        if (error) throw error;
        const publicados = new Map(data.map(p => [p.code, p]));
        const disponibles = lote.filter(code => publicados.has(code));
        for (const code of lote) {
          if (!publicados.has(code)) avisos.push(code + ": ya no está publicado en el catálogo.");
        }
        if (!disponibles.length) continue;
        const respuesta = await fetch("/api/erp-stock?codes=" + encodeURIComponent(disponibles.join(",")), { cache: "no-store" });
        if (!respuesta.ok) throw new Error("No se pudo consultar el stock");
        const stock = (await respuesta.json()).items;
        for (const code of disponibles) {
          const p = publicados.get(code)!;
          const cantidad = cantidades.get(code)!;
          const unidades = stock?.[code]?.units;
          const precio = Number(p.price_dozen);
          if (!stock?.[code]?.found || !Number.isSafeInteger(unidades) ||
              unidades < MINIMO_POR_CODIGO || cantidad < MINIMO_POR_CODIGO ||
              !Number.isFinite(precio) || precio <= 0) {
            avisos.push(p.name + ": no disponible para esta cotización.");
            continue;
          }
          if (unidades < cantidad) avisos.push(p.name + ": de " + cantidad + " a " + unidades + " unidades por disponibilidad.");
          productos.push({ id: p.id, code, name: p.name, price_dozen: precio,
            image_url: p.product_images?.[0]?.image_url ?? null,
            stock_units: unidades, quantity: Math.min(cantidad, unidades) });
        }
      }
      setRevision({ avisos, productos });
    } catch {
      setError("No pudimos verificar los precios o el stock actuales. Intenta de nuevo.");
    } finally {
      setCargando(false);
    }
  }

  function llevarAlCarrito() {
    if (!revision?.productos.length) return;
    try {
      const anterior = JSON.parse(localStorage.getItem("anttonela_cart") ?? "[]");
      if (!Array.isArray(anterior)) throw new Error("Carrito inválido");
      const ids = new Set(revision.productos.map(p => p.id));
      localStorage.setItem("anttonela_cart", JSON.stringify([
        ...anterior.filter(p => !ids.has(p?.id)), ...revision.productos,
      ]));
      router.push("/carrito");
    } catch {
      setError("No se pudo guardar la cotización en tu carrito.");
    }
  }

  return (
    <div style={{ marginTop: 18 }}>
      <button type="button" onClick={consultar} disabled={cargando}>
        {cargando ? "Consultando precios y stock…" : "Volver a cotizar"}
      </button>
      {error && <p role="alert">{error}</p>}
      {revision && (
        <div aria-live="polite">
          <ul>
            {revision.productos.map(p => (
              <li key={p.id}>{p.name} · {p.quantity} unidades · S/ {subtotalMayorista(p.price_dozen, p.quantity).toFixed(2)}</li>
            ))}
            {revision.avisos.map((aviso, i) => <li key={i}>{aviso}</li>)}
          </ul>
          {revision.productos.length > 0 && (
            <>
              <p>Si un modelo ya está en tu carrito, se actualizará con la cantidad de esta cotización.</p>
              <button type="button" onClick={llevarAlCarrito}>Llevar al carrito</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
