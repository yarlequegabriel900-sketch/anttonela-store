import type { Metadata } from "next";
import Link from "next/link";
import { MINIMO_POR_CODIGO, MINIMO_POR_PEDIDO, RECARGO_UNIDAD } from "@/utils/pricing";
import LegalPage from "../_legal/LegalPage";

export const metadata: Metadata = { title: "Guía de compra mayorista | Prendas Anttonela" };

export default function GuiaMayorista() {
  return (
    <LegalPage title="Guía de compra mayorista" description="Cantidades, precios y pasos para solicitar una cotización.">
      <section>
        <h2>Cantidades y precios</h2>
        <ul>
          <li>El pedido debe sumar al menos {MINIMO_POR_PEDIDO} prendas.</li>
          <li>Selecciona al menos {MINIMO_POR_CODIGO} prendas por modelo.</li>
          <li>Desde 12 prendas del mismo modelo se aplica el precio publicado por unidad.</li>
          <li>De {MINIMO_POR_CODIGO} a 11 prendas del mismo modelo, se suman S/ {RECARGO_UNIDAD.toFixed(2)} por unidad.</li>
        </ul>
      </section>
      <section>
        <h2>Cotización y entrega</h2>
        <p>Agrega tus prendas al carrito, completa los datos de envío y coordina tu compra con un asesor por WhatsApp. Puedes solicitar la cotización como invitado.</p>
        <p>Antes de confirmar, consulta con tu asesor las tallas, colores, disponibilidad, forma de pago y condiciones de entrega aplicables a tu pedido.</p>
        <p><Link href="/catalogo">Explorar catálogo</Link> · <Link href="/mis-pedidos">Consultar mi pedido</Link></p>
      </section>
    </LegalPage>
  );
}
