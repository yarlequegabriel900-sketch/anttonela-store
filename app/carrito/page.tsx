"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/utils/client";
import { canOptimizeProductImage, productImageSource } from "@/utils/product-image";
import styles from "./carrito.module.css";
import {
  precioUnitarioMayorista,
  subtotalMayorista,
  faltantesPedido,
  MINIMO_POR_PEDIDO,
} from "@/utils/pricing";
type CartItem = {
  id: string;
  code: string;
  name: string;
  image_url: string | null;
  price_dozen: number;
  stock_units: number;
  quantity: number;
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
export default function CarritoPage() {
    const supabase = createClient();
  const [items, setItems] = useState<CartItem[]>([]);

const [cartLoaded, setCartLoaded] = useState(false);

  const [customerName, setCustomerName] = useState("");
const [customerPhone, setCustomerPhone] = useState("");
const [dni, setDni] = useState("");
const [destination, setDestination] = useState("");
const [agency, setAgency] = useState("");
const [address, setAddress] = useState("");
  const [selectedAdvisor, setSelectedAdvisor] = useState("");
const [isSubmitting, setIsSubmitting] = useState(false);
const submittingRef = useRef(false);
const [cartMessage, setCartMessage] = useState("");

const [customerDataLoaded, setCustomerDataLoaded] =
  useState(false);

useEffect(() => {
  try {
    const saved = sessionStorage.getItem(
      "anttonela_customer_draft"
    );

    if (saved) {
      const data = JSON.parse(saved);

      setCustomerName(data.customerName ?? "");
      setCustomerPhone(data.customerPhone ?? "");
      setDni(data.dni ?? "");
      setDestination(data.destination ?? "");
      setAgency(data.agency ?? "");
      setAddress(data.address ?? "");
      setSelectedAdvisor(data.selectedAdvisor ?? "");
    }
  } catch {
    // Si hay datos dañados, el formulario sigue funcionando.
  } finally {
    setCustomerDataLoaded(true);
  }
}, []);

useEffect(() => {
  if (!customerDataLoaded) return;

  sessionStorage.setItem(
    "anttonela_customer_draft",
    JSON.stringify({
      customerName,
      customerPhone,
      dni,
      destination,
      agency,
      address,
      selectedAdvisor,
    })
  );
}, [
  customerDataLoaded,
  customerName,
  customerPhone,
  dni,
  destination,
  agency,
  address,
  selectedAdvisor,
]);


type CompletedQuote = {
  requestKey: string;
  orderId: string;
  orderNumber: string;
  orderUrl: string;
};

const [completedQuote, setCompletedQuote] =
  useState<CompletedQuote | null>(null);

useEffect(() => {
  try {
    const saved = sessionStorage.getItem(
      "anttonela_completed_quote_v2"
    );

    if (saved) {
      const parsed = JSON.parse(saved);

      if (
        typeof parsed.requestKey === "string" &&
        typeof parsed.orderId === "string" &&
        typeof parsed.orderNumber === "string" &&
        typeof parsed.orderUrl === "string"
      ) {
        setCompletedQuote(parsed);
      }
    }
  } catch {
    // No bloquear el carrito por datos de sesión inválidos.
  }
}, []);

 
useEffect(() => {
  try {
    const savedCart = localStorage.getItem("anttonela_cart");

    if (savedCart) {
      const parsed = JSON.parse(savedCart);
      setItems(Array.isArray(parsed) ? parsed : []);
    }
  } catch {
    setItems([]);
  } finally {
    setCartLoaded(true);
  }
}, []);

  const saveItems = (newItems: CartItem[]) => {
  setItems(newItems);

  localStorage.setItem(
    "anttonela_cart",
    JSON.stringify(newItems)
  );
};

const increaseQuantity = (id: string) => {
  const newItems = items.map((item) => {
    if (item.id !== id) {
      return item;
    }

    return {
      ...item,
      quantity: Math.min(
        item.quantity + 1,
        item.stock_units
      ),
    };
  });

  saveItems(newItems);
};

const decreaseQuantity = (id: string) => {
  const newItems = items.map((item) => {
    if (item.id !== id) {
      return item;
    }

    return {
      ...item,
      quantity: Math.max(
        3,
        item.quantity - 1
      ),
    };
  });

  saveItems(newItems);
};

const removeItem = (id: string) => {
  const newItems = items.filter(
    (item) => item.id !== id
  );

  saveItems(newItems);
};

  const totalUnits = items.reduce(
    (total, item) => total + item.quantity,
    0
  );
 
const totalPrice = items.reduce(
  (total, item) =>
    total +
    subtotalMayorista(
      Number(item.price_dozen),
      item.quantity
    ),
  0
);

const missingUnits = faltantesPedido(totalUnits);
const canQuote = items.length > 0 && missingUnits === 0;

const quoteByWhatsApp = async () => {
setCartMessage("");

if (completedQuote) {
  setCartMessage(
    `Ya registraste la cotización ${completedQuote.orderNumber}. ` +
    `Consulta ese pedido antes de iniciar otra compra.`
  );
  return;
}

if (totalUnits < 12) {
  setCartMessage(
    `PEDIDO MAYORISTA INCOMPLETO\n` +
    `Debes seleccionar mínimo 12 prendas.\n` +
    `Actualmente tienes ${totalUnits}.\n` +
    `Te faltan ${12 - totalUnits} prendas.`
  );
  return;
}

if (items.some((item) => item.quantity < 3)) {
  alert("Cada modelo debe tener mínimo 3 prendas.");
  return;
}
      if (
    !customerName.trim() ||
    !dni.trim() ||
    !customerPhone.trim() ||
    !destination.trim() ||
    !agency.trim() ||
    !address.trim()
  ) {
    alert("Completa todos los datos del cliente para continuar.");
    return;
  }

  if (!/^\d{8}$/.test(dni.trim())) {
    alert("El DNI debe tener 8 dígitos.");
    return;
  }
  if (!selectedAdvisor) {
    alert("Selecciona un asesor para continuar.");
    return;
  }
const advisor = advisors.find(
  (item) => item.id === selectedAdvisor
);
  

  if (!advisor) {
    return;
  }
  if (submittingRef.current) return;

submittingRef.current = true;
setIsSubmitting(true);try {
  
const secureItems = items.map((item) => ({
  product_id: item.id,
  quantity: item.quantity,
}));

// Identificar el contenido de esta cotización.
// El orden de los artículos no afecta su identidad.
const requestPayload = JSON.stringify({
  customer_name: customerName.trim(),
  customer_phone: customerPhone.trim(),
  dni: dni.trim(),
  destination: destination.trim(),
  agency: agency.trim(),
  address: address.trim(),
  advisor_id: advisor.id,
  items: [...secureItems].sort((a, b) =>
    a.product_id.localeCompare(b.product_id)
  ),
});


/*
 * Identificación de cotizaciones.
 * Compatible con HTTP local y HTTPS.
 *
 * El hash permite reconocer reintentos.
 * La seguridad de los pedidos sigue en Supabase.
 */

// Huella local: evita guardar los datos personales completos
// dentro de la identificación de la solicitud.
const calcularHuella = (texto: string): string => {
  let hash1 = 2166136261;
  let hash2 = 2166136261 ^ 0x9e3779b9;

  for (let i = 0; i < texto.length; i++) {
    const codigo = texto.charCodeAt(i);

    hash1 = Math.imul(hash1 ^ codigo, 16777619);
    hash2 = Math.imul(hash2 ^ codigo, 16777619);
  }

  return [
    (hash1 >>> 0).toString(16).padStart(8, "0"),
    (hash2 >>> 0).toString(16).padStart(8, "0"),
  ].join("");
};

const requestFingerprint = calcularHuella(requestPayload);

const storageKey = "anttonela_pending_quote_v2";

let pendingQuote: {
  fingerprint: string;
  requestKey: string;
} | null = null;

try {
  const saved = sessionStorage.getItem(storageKey);
  pendingQuote = saved ? JSON.parse(saved) : null;
} catch {
  pendingQuote = null;
}

// Genera un UUID v4 mediante números aleatorios seguros.
// No depende de crypto.subtle ni de crypto.randomUUID.
const generarRequestKey = (): string => {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);

  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");

  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join("-");
};

// Reintento idéntico: reutilizar la clave.
// Cotización diferente: generar una clave nueva.
const requestKey =
  pendingQuote?.fingerprint === requestFingerprint &&
  typeof pendingQuote.requestKey === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    pendingQuote.requestKey
  )
    ? pendingQuote.requestKey
    : generarRequestKey();


// Guardar antes de enviar, por si falla la conexión.
sessionStorage.setItem(
  storageKey,
  JSON.stringify({
    fingerprint: requestFingerprint,
    requestKey,
  })
);

const { data: order, error: orderError } = await supabase.rpc(
  "create_secure_quote_v2",
  {
    p_customer_name: customerName.trim(),
    p_customer_phone: customerPhone.trim(),
    p_dni: dni.trim(),
    p_destination: destination.trim(),
    p_agency: agency.trim(),
    p_address: address.trim(),
    p_advisor_id: advisor.id,
    p_items: secureItems,
    p_request_key: requestKey,
  }
);


if (orderError || !order) {
  submittingRef.current = false;
setIsSubmitting(false);
  console.error("ERROR CREANDO PEDIDO SEGURO:", orderError);

  const errorMessage = orderError?.message || "";

  if (errorMessage.includes("STOCK_INSUFFICIENT|")) {
    const stockData = errorMessage
      .split("STOCK_INSUFFICIENT|")[1]
      ?.split("|");

    const availableStock = stockData?.[1];
    const productName = stockData?.[2];

    alert(
      `STOCK ACTUALIZADO\n\n` +
      `${productName || "Producto"}\n` +
      `Disponibles ahora: ${availableStock || "0"} unidades\n\n` +
      `Tu carrito NO fue modificado.\n` +
      `Puedes reducir la cantidad, eliminar este producto o seguir comprando.`
    );

    return;
  }

  alert(
    `No se pudo crear el pedido.\n\n` +
    `${errorMessage || "Inténtalo nuevamente."}`
  );

  return;
}


const reservaVencida =
  !order.reserved_until ||
  !Number.isFinite(
    new Date(order.reserved_until).getTime()
  ) ||
  new Date(order.reserved_until).getTime() <= Date.now();

if (
  (order.status && order.status !== "reserved") ||
  reservaVencida
) {
  setCartMessage(
    `El pedido ${order.order_number} ya existe, ` +
    `pero su reserva está vencida o ya no está activa. ` +
    `Contacta con un asesor para verificar su disponibilidad.`
  );

  submittingRef.current = false;
  setIsSubmitting(false);
  return;
}


  
const orderUrl =
  `${window.location.origin}/pedido/${order.order_id}` +
  `?key=${encodeURIComponent(requestKey)}`;


const completedQuote = {
  requestKey,
  orderId: order.order_id,
  orderNumber: order.order_number,
  orderUrl,
};

sessionStorage.setItem(
  "anttonela_completed_quote_v2",
  JSON.stringify(completedQuote)
);

setCompletedQuote(completedQuote);
submittingRef.current = false;
setIsSubmitting(false);

const message = `Hola ${order.advisor_name}, tienes una nueva cotización de PRENDAS ANTTONELA.
Pedido: ${order.order_number}
Cliente: ${customerName.trim()}
Total de unidades: ${totalUnits}
Total del pedido: S/ ${Number(order.total).toFixed(2)}

Ver pedido completo:
${orderUrl}`;

const whatsappUrl =
  `https://wa.me/${order.advisor_phone}?text=${encodeURIComponent(message)}`;

try {
  window.location.assign(whatsappUrl);
} catch {
  alert(
    "El pedido fue creado correctamente, pero no se pudo abrir WhatsApp.\n\n" +
    `Número de pedido: ${order.order_number}\n` +
    `Puedes consultar el pedido en: ${orderUrl}\n\n` +
    "No vuelvas a cotizar el mismo carrito."
  );
}

} catch (error) {
  console.error("ERROR INESPERADO AL COTIZAR:", error);

  alert(
    "No se pudo completar la comunicación con el servidor.\n\n" +
    "Antes de volver a intentarlo, verifica si tu pedido ya fue registrado."
  );

  submittingRef.current = false;
  setIsSubmitting(false);
}
};

if (completedQuote) {
  const advisor = advisors.find(
    (item) => item.id === selectedAdvisor
  );

  const whatsappMessage =
    `Hola, quiero consultar mi cotización de PRENDAS ANTTONELA.\n` +
    `Pedido: ${completedQuote.orderNumber}\n` +
    `Ver pedido: ${completedQuote.orderUrl}`;

  const whatsappUrl = advisor
    ? `https://wa.me/${advisor.phone}?text=${encodeURIComponent(whatsappMessage)}`
    : null;

  const iniciarNuevaCompra = () => {
    const confirmar = window.confirm(
      "¿Deseas iniciar una nueva compra? Tu pedido registrado se conservará en Supabase."
    );

    if (!confirmar) return;

    sessionStorage.removeItem("anttonela_pending_quote_v2");
    sessionStorage.removeItem("anttonela_completed_quote_v2");
    sessionStorage.removeItem("anttonela_customer_draft");
    localStorage.removeItem("anttonela_cart");

    setItems([]);
    setCompletedQuote(null);
    setCustomerName("");
    setCustomerPhone("");
    setDni("");
    setDestination("");
    setAgency("");
    setAddress("");
    setSelectedAdvisor("");
    setCartMessage("");
    setIsSubmitting(false);
    submittingRef.current = false;
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#faf8f5",
        padding: "64px 20px",
        color: "#30231c",
      }}
    >
      <section
        style={{
          maxWidth: 560,
          margin: "0 auto",
          textAlign: "center",
        }}
      >
        <p style={{ letterSpacing: 4, fontSize: 12 }}>
          PRENDAS ANTTONELA
        </p>

        <div
          style={{
            fontSize: 64,
            color: "#4d8061",
            margin: "28px 0 12px",
          }}
        >
          ✓
        </div>

        <h1
          style={{
            fontSize: "clamp(32px, 7vw, 48px)",
            lineHeight: 1.15,
            marginBottom: 18,
          }}
        >
          ¡Pedido registrado con éxito!
        </h1>

        <p style={{ lineHeight: 1.7 }}>
          Tu cotización mayorista fue registrada
          correctamente. Puedes consultar el estado
          de tu pedido o contactar a tu asesor.
        </p>

        <div
          style={{
            padding: 28,
            margin: "32px 0",
            border: "1px solid #dac9b6",
            background: "#f2ece5",
          }}
        >
          <p style={{ fontSize: 12, letterSpacing: 2 }}>
            NÚMERO DE PEDIDO
          </p>

          <strong
            style={{
              display: "block",
              fontSize: 36,
              marginTop: 12,
            }}
          >
            {completedQuote.orderNumber}
          </strong>
        </div>

        <a
          href={completedQuote.orderUrl}
          style={{
            display: "block",
            padding: 18,
            background: "#30231c",
            color: "#ffffff",
            textDecoration: "none",
            fontWeight: 700,
            marginBottom: 12,
          }}
        >
          VER MI PEDIDO
        </a>

        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "block",
              padding: 18,
              background: "#e9dfd3",
              color: "#30231c",
              textDecoration: "none",
              fontWeight: 700,
              marginBottom: 12,
            }}
          >
            CONTACTAR A MI ASESOR
          </a>
        )}

        <button
          type="button"
          onClick={iniciarNuevaCompra}
          style={{
            width: "100%",
            padding: 18,
            border: "1px solid #30231c",
            background: "transparent",
            color: "#30231c",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          INICIAR NUEVA COMPRA
        </button>

        <p
          style={{
            marginTop: 28,
            fontSize: 13,
            color: "#76665b",
          }}
        >
          Conserva tu número de pedido para futuras consultas.
        </p>
      </section>
    </main>
  );
}

  return (
    <main className={`cart-page ${styles.fashionCart}`}>
      <header className="cart-header">
        <Link href="/catalogo">
          ← SEGUIR COMPRANDO
        </Link>

        <div>
          <span>PRENDAS</span>
          <strong>ANTTONELA</strong>
        </div>
      </header>

      <section className="cart-container">
        <p className="cart-eyebrow">
          PEDIDO MAYORISTA
        </p>

        <h1>Tu carrito</h1>

        <p>
          {totalUnits} unidades seleccionadas
        </p>

        
{!cartLoaded ? (
  <div
    role="status"
    style={{
      padding: "36px 20px",
      textAlign: "center",
      color: "#76665b",
    }}
  >
    Recuperando tu carrito...
  </div>
) : items.length === 0 ? (

          <div className="cart-empty">
            <h2>Tu carrito está vacío</h2>

            <p>
              Agrega prendas desde nuestro catálogo para comenzar tu pedido.
            </p>

            <Link href="/#catalogo">
              VER CATÁLOGO
            </Link>
          </div>
        ) : (
          <div>
           {items.map((item) => (
  <div key={item.id} className={styles.cartItem}>
                {item.image_url && (
                  <Image
                    src={productImageSource(item.image_url, "thumbnail")}
                    alt={item.name}
                    width={100}
                    height={100}
                    loading="lazy"
                    unoptimized={!canOptimizeProductImage(productImageSource(item.image_url, "thumbnail"))}
                    style={{ height: "auto" }}
                  />
                )}

                <div>
                  <span>CÓDIGO {item.code}</span>
                  <h2>{item.name}</h2>
                  <p className="cart-item-price">
S/ {precioUnitarioMayorista(
  Number(item.price_dozen),
  item.quantity
).toFixed(2)} c/u
</p>

<p className="cart-item-subtotal">
  Subtotal: S/{" "}
  {subtotalMayorista(
  Number(item.price_dozen),
  item.quantity
).toFixed(2)}
</p>
                  <div className="cart-quantity">
  <span>CANTIDAD</span>

  <div className="cart-quantity-controls">
    <button
      type="button"
      onClick={() => decreaseQuantity(item.id)}
      disabled={item.quantity <= 3}
    >
      −
    </button>

    <strong>{item.quantity}</strong>

    <button
      type="button"
      onClick={() => increaseQuantity(item.id)}
      disabled={item.quantity >= item.stock_units}
    >
      +
    </button>

    <small>unidades</small>
  </div>
</div>

<button
  type="button"
  className="cart-remove-button"
  onClick={() => removeItem(item.id)}
>
  ELIMINAR
</button>
                </div>
              </div>
            ))}
            <div className="cart-customer-data">
  <p className="cart-customer-eyebrow">DATOS DEL CLIENTE</p>
  <h2>Datos para el envío</h2>

  <div className="cart-customer-grid">
    <label>
      NOMBRE COMPLETO
      <input
        type="text"
        value={customerName}
        onChange={(event) => setCustomerName(event.target.value)}
        placeholder="Nombre y apellidos"
      />
    </label>

    <label>
      DNI
      <input
        type="text"
        value={dni}
        onChange={(event) => setDni(event.target.value)}
        placeholder="DNI"
        maxLength={8}
      />
    </label>

    <label>
      TELÉFONO
      <input
        type="tel"
        value={customerPhone}
        onChange={(event) => setCustomerPhone(event.target.value)}
        placeholder="Número de contacto"
      />
    </label>

    <label>
      DESTINO
      <input
        type="text"
        value={destination}
        onChange={(event) => setDestination(event.target.value)}
        placeholder="Ej. Piura"
      />
    </label>

    <label>
      AGENCIA
      <input
        type="text"
        value={agency}
        onChange={(event) => setAgency(event.target.value)}
        placeholder="Ej. Flores"
      />
    </label>

    <label>
      DIRECCIÓN
      <input
        type="text"
        value={address}
        onChange={(event) => setAddress(event.target.value)}
        placeholder="Dirección de entrega o referencia"
      />
    </label>
  </div>
</div>

{items.length > 0 && (
  <div
   className={styles.orderStatus}
    role="status"
    aria-live="polite"
    style={{
      margin: "24px 0",
      padding: "18px 22px",
      border: "1px solid #d9c9b7",
      background: "#f7f0e8",
      color: "#30231c",
      lineHeight: 1.7,
    }}
  >
    {canQuote ? (
      <strong>
        ✓ Pedido mayorista completo.
        Ya puedes solicitar tu cotización.
      </strong>
    ) : (
      <>
        <strong>
          Pedido mayorista incompleto
        </strong>
        <p style={{ margin: "6px 0 0" }}>
          Tienes {totalUnits} de {MINIMO_POR_PEDIDO} prendas.
          Te faltan {missingUnits} unidades para cotizar
          con un asesor.
        </p>
      </>
    )}
  </div>
)}
{cartMessage && (
  <div
    role="alert"
    aria-live="assertive"
  style={{
  backgroundColor: "#FFF1F2",
  color: "#9F1239",
  border: "1px solid #FDA4AF",
  borderRadius: "10px",
  padding: "14px",
  marginBottom: "14px",
  fontSize: "14px",
  lineHeight: "1.6",
  whiteSpace: "pre-line",
  overflowWrap: "anywhere",
  width: "100%",
  boxSizing: "border-box",
}}
  >
    {cartMessage}
  </div>
)}
            <div className="cart-summary">
  <div>
    <div className="cart-quote">
  <div className="cart-advisor">
    <span>SELECCIONA TU ASESOR</span>

    <select
      value={selectedAdvisor}
      onChange={(event) =>
        setSelectedAdvisor(event.target.value)
      }
    >
      <option value="">Elegir asesor</option>

    {advisors.map((advisor) => (
  <option
    key={advisor.id}
    value={advisor.id}
  >
    {advisor.name}
  </option>
))}
    </select>
  </div>

 <button
  type="button"
  className="cart-whatsapp-button"
  onClick={quoteByWhatsApp}
 disabled={isSubmitting || !canQuote || !!completedQuote}
>

{isSubmitting
  ? "PROCESANDO PEDIDO..."
  : !canQuote
    ? `FALTAN ${missingUnits} PRENDAS`
    : "COTIZAR POR WHATSAPP"}

</button>
</div>
    <span>TOTAL DE UNIDADES</span>
    <strong>{totalUnits}</strong>
  </div>

  <div>
    <span>TOTAL DEL PEDIDO</span>
    <strong>S/ {totalPrice.toFixed(2)}</strong>
  </div>
</div>
          </div>
        )}
      </section>
    </main>
  );
}
