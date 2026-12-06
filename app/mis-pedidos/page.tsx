
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/utils/client";

type SavedOrder = {
  requestKey: string;
  orderId: string;
  orderNumber: string;
  advisorId: string;
};

type OrderItem = {
  code: string;
  name: string;
  quantity: number;
  price: number;
  subtotal: number;
};

type AccountOrder = {
  order_id: string;
  order_number: string;
  status: string;
  total: number;
  created_at: string;
  reserved_until: string | null;
  advisor_name: string | null;
  advisor_phone: string | null;
  items: OrderItem[];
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

const buttonStyle: React.CSSProperties = {
  display: "block",
  padding: 16,
  textAlign: "center",
  textDecoration: "none",
  fontWeight: 700,
};


function estadoPedido(status: string) {
  const estados: Record<string, string> = {
    pending: "PENDIENTE DE PAGO",
    reserved: "PENDIENTE DE PAGO",
    confirmed: "PAGO CONFIRMADO",
    preparing: "EN PREPARACIÓN",
    shipped: "ENVIADO",
    cancelled: "ANULADO",
    expired: "RESERVA VENCIDA",
  };

  return estados[status] || status.toUpperCase();
}

const etapasPedido = [
  "PENDIENTE DE PAGO",
  "PAGO CONFIRMADO",
  "EN PREPARACIÓN",
  "ENVIADO",
];

function indiceEtapaPedido(status: string) {
  const indices: Record<string, number> = {
    pending: 0,
    reserved: 0,
    confirmed: 1,
    preparing: 2,
    shipped: 3,
  };

  return indices[status] ?? -1;
}


function dinero(value: number) {
  return `S/ ${Number(value || 0).toFixed(2)}`;
}

function leerHistorialLocal(storageKey: string): SavedOrder[] {
  try {
  const saved = localStorage.getItem(storageKey);

    const parsed: unknown = saved ? JSON.parse(saved) : [];

    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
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
  } catch {
    return [];
  }
}

function validarPedidosCuenta(value: unknown): AccountOrder[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter(
      (item) =>
        item !== null &&
        typeof item === "object" &&
        typeof item.order_id === "string" &&
        uuidPattern.test(item.order_id) &&
        typeof item.order_number === "string"
    )
    .map((item) => {
      const order = item as Record<string, unknown>;

      const items = Array.isArray(order.items)
        ? order.items
            .filter(
              (product) =>
                product !== null &&
                typeof product === "object"
            )
            .map((product) => {
              const p = product as Record<string, unknown>;

              return {
                code: String(p.code ?? ""),
                name: String(p.name ?? ""),
                quantity: Number(p.quantity ?? 0),
                price: Number(p.price ?? 0),
                subtotal: Number(p.subtotal ?? 0),
              };
            })
        : [];

      return {
        order_id: String(order.order_id),
        order_number: String(order.order_number),
        status: String(order.status ?? ""),
        total: Number(order.total ?? 0),
        created_at: String(order.created_at ?? ""),
        reserved_until:
          typeof order.reserved_until === "string"
            ? order.reserved_until
            : null,
        advisor_name:
          typeof order.advisor_name === "string"
            ? order.advisor_name
            : null,
        advisor_phone:
          typeof order.advisor_phone === "string"
            ? order.advisor_phone
            : null,
        items,
      };
    });
}

function SeguimientoPedido({ status }: { status: string }) {
  const etapaActual = indiceEtapaPedido(status);

  if (etapaActual < 0) {
    return (
      <div
        role="status"
        style={{
          margin: "20px 0",
          padding: 18,
          border: "1px solid #e2cfc5",
          background: "#faf3ed",
          borderRadius: 10,
        }}
      >
        <strong style={{ color: "#8b4428" }}>
          {estadoPedido(status)}
        </strong>
        <p style={{ margin: "8px 0 0", fontSize: 13 }}>
          {status === "cancelled"
            ? "Este pedido fue anulado."
            : status === "expired"
              ? "Esta reserva anterior venció. Consulta con tu asesor."
              : "Consulta con tu asesor el estado de este pedido."}
        </p>
      </div>
    );
  }

  return (
    <section
      aria-label="Seguimiento del pedido"
      style={{
        margin: "22px 0",
        padding: "20px 16px",
        border: "1px solid #e9dfd5",
        borderRadius: 12,
        background: "#fcfaf7",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 22,
        }}
      >
        <span
          style={{
            fontSize: 11,
            letterSpacing: 1.4,
            color: "#927853",
            fontWeight: 700,
          }}
        >
          SEGUIMIENTO DEL PEDIDO
        </span>

        <strong style={{ fontSize: 12, color: "#30231c" }}>
          {estadoPedido(status)}
        </strong>
      </div>

      <div style={{ overflowX: "auto" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, minmax(140px, 1fr))",
            minWidth: 560,
          }}
        >
          {etapasPedido.map((etapa, index) => {
            const completada = index < etapaActual;
            const actual = index === etapaActual;
            const alcanzada = index <= etapaActual;

            return (
              <div
                key={etapa}
                style={{ paddingRight: 8 }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <span
                    style={{
                      width: 30,
                      height: 30,
                      flexShrink: 0,
                      borderRadius: "50%",
                      display: "grid",
                      placeItems: "center",
                      background: alcanzada
                        ? "#30231c"
                        : "#ffffff",
                      color: alcanzada
                        ? "#ffffff"
                        : "#a99b8e",
                      border: alcanzada
                        ? "1px solid #30231c"
                        : "1px solid #dccfc2",
                      fontSize: 12,
                      fontWeight: 700,
                    }}
                  >
                    {completada ? "✓" : index + 1}
                  </span>

                  {index < etapasPedido.length - 1 && (
                    <div
                      style={{
                        height: 2,
                        flex: 1,
                        background: completada
                          ? "#a88858"
                          : "#e5dacf",
                      }}
                    />
                  )}
                </div>

                <p
                  style={{
                    margin: "12px 0 0",
                    fontSize: 11,
                    lineHeight: 1.5,
                    fontWeight: actual ? 700 : 500,
                    color: alcanzada
                      ? "#30231c"
                      : "#9b9087",
                  }}
                >
                  {etapa}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {status === "reserved" && (
        <p
          style={{
            fontSize: 12,
            color: "#776c64",
            margin: "18px 0 0",
          }}
        >
          Tus prendas están reservadas. Coordina el pago
          con tu asesor para confirmar la compra.
        </p>
      )}
    </section>
  );
}

function EncabezadoPedido({
  etiqueta,
  numero,
  whatsappUrl,
}: {
  etiqueta: string;
  numero: string;
  whatsappUrl: string | null;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-start",
        flexWrap: "wrap",
        gap: 14,
        marginBottom: 18,
      }}
    >
      <div>
        <p
          style={{
            fontSize: 11,
            letterSpacing: 2,
            color: "#a88858",
            margin: "0 0 10px",
          }}
        >
          {etiqueta}
        </p>

        <h2
          style={{
            fontFamily: "Georgia, serif",
            fontSize: 30,
            margin: 0,
          }}
        >
          {numero}
        </h2>
      </div>

      {whatsappUrl && (
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-flex",
            alignItems: "center",
            border: "1px solid #d6c7b5",
            borderRadius: 999,
            padding: "10px 13px",
            color: "#30231c",
            background: "#faf8f5",
            fontSize: 11,
            fontWeight: 700,
            textDecoration: "none",
          }}
        >
          CONTACTAR ASESOR ↗
        </a>
      )}
    </div>
  );
}

export default function MisPedidosPage() {
  const [localOrders, setLocalOrders] = useState<
    SavedOrder[]
  >([]);

  const [accountOrders, setAccountOrders] = useState<
    AccountOrder[]
  >([]);

  const [loaded, setLoaded] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

const [customerName, setCustomerName] = useState("");
const [customerEmail, setCustomerEmail] = useState("");
const [signingOut, setSigningOut] = useState(false);

  const [accountError, setAccountError] = useState("");
const [recoveryNumber, setRecoveryNumber] = useState("");
const [recoveryKey, setRecoveryKey] = useState("");
const [recoveryLoading, setRecoveryLoading] = useState(false);
const [recoveryMessage, setRecoveryMessage] = useState("");
  useEffect(() => {
    let active = true;

async function cargarPedidos() {
  try {
        const supabase = createClient();

        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (!active) return;


if (
  userError &&
  userError.name !== "AuthSessionMissingError"
) {
  setAccountError(
    "No se pudo comprobar tu sesión. Tus pedidos locales siguen disponibles."
  );
  return;
}

// Un visitante sin sesión puede consultar su historial local.

const storageKey = user
  ? `anttonela_orders_v1_user_${user.id}`
  : "anttonela_orders_v1_guest";

const pedidosGuardados = leerHistorialLocal(storageKey);

const pedidosInvitado = !user
  ? leerHistorialLocal("anttonela_orders_v1")
  : [];

const pedidosUnicos = new Map<string, SavedOrder>();

for (const pedido of [...pedidosInvitado, ...pedidosGuardados]) {
  pedidosUnicos.set(pedido.orderId, pedido);
}

setLocalOrders([...pedidosUnicos.values()]);

if (!user) return;



setSignedIn(true);

const fullName = user.user_metadata?.full_name;

setCustomerName(
  typeof fullName === "string" && fullName.trim()
    ? fullName.trim()
    : "Cliente"
);

setCustomerEmail(user.email ?? "");


        const { data, error } = await supabase.rpc(
          "get_my_orders"
        );

        if (!active) return;

        if (error) {
          console.error(
            "Error consultando pedidos de cuenta:",
            error
          );

          setAccountError(
            "No se pudieron cargar los pedidos de tu cuenta. Intenta actualizar la página."
          );
          return;
        }

        setAccountOrders(validarPedidosCuenta(data));
      } catch (error) {
        console.error(
          "Error cargando historial de pedidos:",
          error
        );

        if (active) {
          setAccountError(
            "No se pudo conectar con Supabase. Tus pedidos locales siguen disponibles."
          );
        }
      } finally {
        if (active) setLoaded(true);
      }
    }

    void cargarPedidos();

    return () => {
      active = false;
    };
  }, []);

async function recuperarPedidoInvitado() {
  if (recoveryLoading) return;

  const numero = recoveryNumber.trim().toUpperCase();
  const clave = recoveryKey.trim();

  setRecoveryMessage("");

  if (!/^ANT-\d+$/.test(numero) || !uuidPattern.test(clave)) {
    setRecoveryMessage("Ingresa un número de pedido y una clave privada válidos.");
    return;
  }

  setRecoveryLoading(true);

  try {
    const supabase = createClient();

    const { data, error } = await supabase.rpc(
      "anttonela_recuperar_pedido",
      {
        p_order_number: numero,
        p_request_key: clave,
      }
    );

    if (error) {
      console.error("Error al recuperar pedido:", error);
      setRecoveryMessage("No se pudo consultar el pedido. Intenta nuevamente.");
      return;
    }

    if (typeof data !== "string" || !uuidPattern.test(data)) {
      setRecoveryMessage("Número de pedido o clave privada incorrectos.");
      return;
    }

    const nuevo: SavedOrder = {
      orderId: data,
      orderNumber: numero,
      requestKey: clave,
      advisorId: "",
    };

  const {
  data: { user: recoveryUser },
  error: recoveryAuthError,
} = await supabase.auth.getUser();

if (
  recoveryAuthError &&
  recoveryAuthError.name !== "AuthSessionMissingError"
) {
  setRecoveryMessage(
    "No se pudo comprobar la sesión. Intenta nuevamente."
  );
  return;
}

const recoveryStorageKey = recoveryUser
  ? `anttonela_orders_v1_user_${recoveryUser.id}`
  : "anttonela_orders_v1_guest";

const anteriores = leerHistorialLocal(recoveryStorageKey);

    const actualizados = [
      nuevo,
      ...anteriores.filter(
        (pedido) => pedido.orderId !== data
      ),
    ];

   localStorage.setItem(
  recoveryStorageKey,
  JSON.stringify(actualizados)
);

    setLocalOrders((prev) => [
      nuevo,
      ...prev.filter(
        (pedido) => pedido.orderId !== data
      ),
    ]);

    setRecoveryMessage("Pedido recuperado correctamente. Ya puedes ver su detalle.");
    setRecoveryKey("");
  } catch (error) {
    console.error("Error recuperando pedido:", error);
    setRecoveryMessage("No se pudo guardar el pedido en este dispositivo.");
  } finally {
    setRecoveryLoading(false);
  }
}

async function cerrarSesionCliente() {
  if (signingOut) return;

  setSigningOut(true);

  try {
    const supabase = createClient();

    const { error } = await supabase.auth.signOut({
      scope: "local",
    });

    if (error) {
      setAccountError(
        "No se pudo cerrar la sesión. Intenta nuevamente."
      );
      return;
    }

    setSignedIn(false);
    setCustomerName("");
    setCustomerEmail("");
    setAccountOrders([]);
    setAccountError("");

    window.location.assign("/login");
  } catch {
    setAccountError(
      "Ocurrió un error al cerrar la sesión."
    );
  } finally {
    setSigningOut(false);
  }
}

  const accountIds = new Set(
    accountOrders.map((order) => order.order_id)
  );

  const soloLocales = localOrders.filter(
    (order) => !accountIds.has(order.orderId)
  );

  const totalPedidos =
    accountOrders.length + soloLocales.length;

  const localPorId = new Map(
    localOrders.map((order) => [order.orderId, order])
  );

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

        <p
          style={{
            color: "#776c64",
            lineHeight: 1.7,
          }}
        >
          {signedIn
            ? "Consulta los pedidos vinculados a tu cuenta y las cotizaciones guardadas en este navegador."
            : "Consulta tus cotizaciones guardadas en este navegador. Inicia sesión para consultar también los pedidos vinculados a tu cuenta desde otros dispositivos."}
        </p>

{signedIn && (
  <div
    style={{
      marginTop: 24,
      padding: "22px 24px",
      background: "#ffffff",
      border: "1px solid #e0d4c9",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 18,
    }}
  >
    <div style={{ minWidth: 0 }}>
      <p
        style={{
          fontSize: 11,
          letterSpacing: 2,
          color: "#a88858",
          margin: "0 0 10px",
        }}
      >
        MI CUENTA
      </p>

      <h2
        style={{
          fontSize: 23,
          margin: "0 0 6px",
          fontFamily: "Georgia, serif",
        }}
      >
        {customerName}
      </h2>

      <p
        style={{
          fontSize: 14,
          color: "#776c64",
          margin: "0 0 8px",
          overflowWrap: "anywhere",
        }}
      >
        {customerEmail}
      </p>

      <p
        style={{
          fontSize: 12,
          color: "#397452",
          margin: 0,
        }}
      >
        ● Sesión iniciada
      </p>
    </div>

    <button
      type="button"
      onClick={() => void cerrarSesionCliente()}
      disabled={signingOut}
      style={{
        padding: "12px 18px",
        background: "#30231c",
        color: "#ffffff",
        border: "none",
        cursor: signingOut ? "wait" : "pointer",
        fontWeight: 600,
      }}
    >
      {signingOut
        ? "CERRANDO SESIÓN..."
        : "CERRAR SESIÓN"}
    </button>
  </div>
)}

{loaded && (
  <section
    style={{
      marginTop: 24,
      padding: 22,
      border: "1px solid #e0d4c9",
      background: "#ffffff",
      borderRadius: 12,
    }}
  >
    <h2>Recuperar mi pedido</h2>

    <p style={{ color: "#776c64", lineHeight: 1.6 }}>
      Recupera un pedido desde otro dispositivo
      utilizando su número y clave privada.
    </p>

    <input
      type="text"
      placeholder="Número de pedido: ANT-0028"
      value={recoveryNumber}
      onChange={(e) => setRecoveryNumber(e.target.value)}
      autoComplete="off"
      style={{
        width: "100%",
        padding: 14,
        marginBottom: 12,
        boxSizing: "border-box",
      }}
    />

    <input
      type="password"
      placeholder="Clave privada del pedido"
      value={recoveryKey}
      onChange={(e) => setRecoveryKey(e.target.value)}
      autoComplete="off"
      style={{
        width: "100%",
        padding: 14,
        marginBottom: 12,
        boxSizing: "border-box",
      }}
    />

    <button
      type="button"
      onClick={() => void recuperarPedidoInvitado()}
      disabled={recoveryLoading}
      style={{
        width: "100%",
        padding: 14,
        background: "#30231c",
        color: "#ffffff",
        border: 0,
        cursor: recoveryLoading ? "wait" : "pointer",
        fontWeight: 700,
      }}
    >
      {recoveryLoading
        ? "VERIFICANDO..."
        : "RECUPERAR MI PEDIDO"}
    </button>

    {recoveryMessage && (
      <p role="status" style={{ marginTop: 14 }}>
        {recoveryMessage}
      </p>
    )}
  </section>
)}

        {loaded && (
          <p style={{ marginTop: 16 }}>
            <Link href="/login">
              INICIAR SESIÓN
            </Link>
            {" · "}
            <Link href="/registro">
              CREAR CUENTA
            </Link>
          </p>
        )}

        {accountError && (
          <p
            role="alert"
            style={{
              padding: 14,
              background: "#fff1e9",
              color: "#8b4428",
              marginTop: 22,
            }}
          >
            {accountError}
          </p>
        )}

        {!loaded ? (
          <p style={{ marginTop: 35 }}>
            Cargando tus pedidos...
          </p>
        ) : totalPedidos === 0 ? (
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
              Los nuevos pedidos aparecerán aquí cuando
              estén vinculados a tu cuenta o guardados
              en este navegador.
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
            {accountOrders.map((order) => {
              const local = localPorId.get(order.order_id);

              const advisor = local
                ? advisors.find(
                    (item) => item.id === local.advisorId
                  )
                : advisors.find(
                    (item) =>
                      item.phone === order.advisor_phone
                  );

              const advisorName =
                order.advisor_name ||
                advisor?.name ||
                "Por verificar";

              const advisorPhone =
                order.advisor_phone &&
                /^\\d{9,15}$/.test(order.advisor_phone)
                  ? order.advisor_phone
                  : advisor?.phone;

              const detailUrl = local
                ? `/pedido/${encodeURIComponent(
                    order.order_id
                  )}?key=${encodeURIComponent(
                    local.requestKey
                  )}`
                : null;

              const message =
                `Hola, quiero consultar mi pedido de PRENDAS ANTTONELA.\n` +
                `Pedido: ${order.order_number}`;

              const whatsappUrl = advisorPhone
                ? `https://wa.me/${advisorPhone}?text=${encodeURIComponent(
                    message
                  )}`
                : null;

              return (
                <article
                  key={order.order_id}
                  style={{
                    background: "#ffffff",
                    border: "1px solid #ded0c1",
                    padding: "24px 20px",
                  }}
                >

<EncabezadoPedido
  etiqueta="PEDIDO DE MI CUENTA"
  numero={order.order_number}
  whatsappUrl={whatsappUrl}
/>

<SeguimientoPedido status={order.status} />


                  <p>Total: {dinero(order.total)}</p>
                  <p>Asesor: {advisorName}</p>

                  {order.items.length > 0 && (
                    <div
                      style={{
                        borderTop: "1px solid #e9dfd3",
                        marginTop: 18,
                        paddingTop: 12,
                      }}
                    >
                      {order.items.map((item, index) => (
                        <p
                          key={`${item.code}-${index}`}
                          style={{
                            color: "#76665b",
                            fontSize: 14,
                          }}
                        >
                          {item.code} — {item.name}
                          {" · "}
                          {item.quantity} prendas
                          {" · "}
                          {dinero(item.subtotal)}
                        </p>
                      ))}
                    </div>
                  )}

                  {detailUrl && (
                    <Link
                      href={detailUrl}
                      style={{
                        ...buttonStyle,
                        background: "#eee6dd",
                        color: "#30231c",
                        marginTop: 22,
                      }}
                    >
                      VER DETALLE DEL PEDIDO
                    </Link>
                  )}


                </article>
              );
            })}

            {soloLocales.map((order) => {
              const advisor = advisors.find(
                (item) => item.id === order.advisorId
              );

              const detailUrl =
                `/pedido/${encodeURIComponent(
                  order.orderId
                )}?key=${encodeURIComponent(
                  order.requestKey
                )}`;

              const message =
                `Hola${advisor ? ` ${advisor.name}` : ""}, ` +
                `quiero consultar mi pedido de PRENDAS ANTTONELA.\n` +
                `Pedido: ${order.orderNumber}\n` +
                `Ver pedido: ${window.location.origin}${detailUrl}`;

              const whatsappUrl = advisor
                ? `https://wa.me/${
                    advisor.phone
                  }?text=${encodeURIComponent(message)}`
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


<EncabezadoPedido
  etiqueta="PEDIDO GUARDADO EN ESTE NAVEGADOR"
  numero={order.orderNumber}
  whatsappUrl={whatsappUrl}
/>


                  <p style={{ color: "#76665b" }}>
                    Asesor: {advisor?.name ?? "Por verificar"}
                  </p>

                  <p
                    style={{
                      fontSize: 13,
                      color: "#76665b",
                    }}
                  >
                    Consulta el detalle para conocer el
                    estado actual de tu cotización.
                  </p>

                  <Link
                    href={detailUrl}
                    style={{
                      ...buttonStyle,
                      background: "#eee6dd",
                      color: "#30231c",
                      marginTop: 22,
                    }}
                  >
                    VER DETALLE DEL PEDIDO
                  </Link>

                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
7