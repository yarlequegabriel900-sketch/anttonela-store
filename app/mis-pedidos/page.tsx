
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type SavedOrder = {
  requestKey: string;
  orderId: string;
  orderNumber: string;
  advisorId: string;
};

const advisors = [
  {
    id: "77cb099f-aace-4464-837b-91c5fb652dcf",
    name: "Fernando",
    phone: "51922145920",
  },
  {
    id: "ec922c3a-e819-4461-8cba-411bd141ce73",
    name: "David",
    phone: "51922568509",
  },
  {
    id: "64bca486-c085-479f-b41b-b3fcc058a360",
    name: "Gabriel",
    phone: "51926154709",
  },
];

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function MisPedidosPage() {
  const [orders, setOrders] = useState<SavedOrder[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("anttonela_orders_v1");
      const parsed: unknown = saved ? JSON.parse(saved) : [];

      if (Array.isArray(parsed)) {
        const validOrders = parsed.filter(
          (item): item is SavedOrder =>
            item !== null &&
            typeof item === "object" &&
            typeof item.orderNumber === "string" &&
            typeof item.orderId === "string" &&
            uuidPattern.test(item.orderId) &&
            typeof item.requestKey === "string" &&
            uuidPattern.test(item.requestKey) &&
            typeof item.advisorId === "string"
        );

        setOrders(validOrders);
      }
    } catch {
      setOrders([]);
    } finally {
      setLoaded(true);
    }
  }, []);

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#faf8f5",
        color: "#30231c",
        padding: "32px 18px 70px",
      }}
    >
      <section style={{ maxWidth: 760, margin: "0 auto" }}>
        <Link
          href="/catalogo"
          style={{
            color: "#30231c",
            textDecoration: "none",
            fontWeight: 600,
          }}
        >
          ← VOLVER AL CATÁLOGO
        </Link>

        <p
          style={{
            marginTop: 45,
            fontSize: 12,
            letterSpacing: 3,
            color: "#a88858",
          }}
        >
          PRENDAS ANTTONELA
        </p>

        <h1
          style={{
            fontFamily: "Georgia, serif",
            fontSize: "clamp(36px, 8vw, 52px)",
            margin: "12px 0",
          }}
        >
          Mis pedidos
        </h1>

        <p style={{ color: "#776c64", lineHeight: 1.7 }}>
          Consulta tus cotizaciones registradas desde este
          navegador y contacta al asesor asignado a cada pedido.
        </p>

        {!loaded ? (
          <p style={{ marginTop: 35 }}>
            Cargando tus pedidos...
          </p>
        ) : orders.length === 0 ? (
          <div
            style={{
              marginTop: 35,
              border: "1px solid #e0d4c9",
              padding: 28,
              background: "#ffffff",
              textAlign: "center",
            }}
          >
            <h2>Aún no tienes pedidos guardados</h2>
            <p>
              Los nuevos pedidos que registres desde este
              navegador aparecerán aquí.
            </p>

            <Link href="/catalogo">
              EXPLORAR CATÁLOGO
            </Link>
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gap: 20,
              marginTop: 32,
            }}
          >
            {orders.map((order) => {
              const advisor = advisors.find(
                (item) => item.id === order.advisorId
              );

              const detailUrl =
                `/pedido/${encodeURIComponent(order.orderId)}` +
                `?key=${encodeURIComponent(order.requestKey)}`;

              const message =
                `Hola${advisor ? ` ${advisor.name}` : ""}, ` +
                `quiero consultar mi pedido de PRENDAS ANTTONELA.\n` +
                `Pedido: ${order.orderNumber}\n` +
                `Ver pedido: ${window.location.origin}${detailUrl}`;

              const whatsappUrl = advisor
                ? `https://wa.me/${advisor.phone}?text=${encodeURIComponent(message)}`
                : null;

              return (
                <article
                  key={order.orderId}
                  style={{
                    background: "#ffffff",
                    border: "1px solid #ded0c1",
                    padding: "24px 20px",
                  }}
                >
                  <p
                    style={{
                      fontSize: 12,
                      letterSpacing: 2,
                      color: "#a88858",
                    }}
                  >
                    NÚMERO DE PEDIDO
                  </p>

                  <h2
                    style={{
                      fontFamily: "Georgia, serif",
                      fontSize: 30,
                      margin: "10px 0",
                    }}
                  >
                    {order.orderNumber}
                  </h2>

                  <p style={{ color: "#76665b" }}>
                    Asesor: {advisor?.name ?? "Por verificar"}
                  </p>

                  <p style={{ fontSize: 13, color: "#76665b" }}>
                    Consulta el detalle para conocer el estado
                    actual de tu cotización.
                  </p>

                  <Link
                    href={detailUrl}
                    style={{
                      display: "block",
                      background: "#eee6dd",
                      color: "#30231c",
                      padding: 16,
                      marginTop: 22,
                      textAlign: "center",
                      textDecoration: "none",
                      fontWeight: 700,
                    }}
                  >
                    VER DETALLE DEL PEDIDO
                  </Link>

                  {whatsappUrl && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: "block",
                        background: "#30231c",
                        color: "#ffffff",
                        padding: 16,
                        marginTop: 12,
                        textAlign: "center",
                        textDecoration: "none",
                        fontWeight: 700,
                      }}
                    >
                      CONTACTAR A {advisor?.name.toUpperCase()}
                    </a>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
