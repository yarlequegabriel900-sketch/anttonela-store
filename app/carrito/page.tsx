"use client";

import WholesalePriceNotice from "../WholesalePriceNotice";
import StoreHeader from "../StoreHeader";
import StoreFooter from "../StoreFooter";
import Image from "next/image";
import Link from "next/link";
import { recordCartStage } from "@/utils/store-cart-metrics";
import { cartMetricKey, preferenceChanged } from "@/utils/store-metric-preference";
import QuantityInput from "../QuantityInput";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/utils/client";
import { canOptimizeProductImage, productImageSource } from "@/utils/product-image";
import styles from "./carrito.module.css";
import {
  precioUnitarioMayorista,
  subtotalMayorista,
  faltantesPedido,
  MINIMO_POR_CODIGO,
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

const [customerDraftKey, setCustomerDraftKey] =
  useState("");

const [profileAutofilled, setProfileAutofilled] =
  useState(false);

useEffect(() => {
  let active = true;

  async function cargarBorradorCliente() {
    try {
      const client = createClient();

      const {
        data: { user },
        error,
      } = await client.auth.getUser();

      if (!active) return;

      if (
        error &&
        error.name !== "AuthSessionMissingError"
      ) {
        console.error(
          "Error comprobando la sesión del cliente:",
          error
        );
        return;
      }

      const draftKey = user
        ? `anttonela_customer_draft_user_${user.id}`
        : "anttonela_customer_draft_guest";

      // No reutilizar el borrador antiguo sin propietario.
      sessionStorage.removeItem(
        "anttonela_customer_draft"
      );

      const saved = sessionStorage.getItem(draftKey);
      const parsed: unknown = saved
        ? JSON.parse(saved)
        : null;

      const draft: Record<string, unknown> =
        parsed !== null &&
        typeof parsed === "object" &&
        !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : {};

      if (!active) return;

      const texto = (value: unknown): string =>
        typeof value === "string" ? value : "";

      setCustomerName(texto(draft.customerName));
      setCustomerPhone(texto(draft.customerPhone));
      setDni(texto(draft.dni));
      setDestination(texto(draft.destination));
      setAgency(texto(draft.agency));
      setAddress(texto(draft.address));
      setSelectedAdvisor(texto(draft.selectedAdvisor));

      setCustomerDraftKey(draftKey);
      setCustomerDataLoaded(true);
    } catch (error) {
      console.error(
        "No se pudo recuperar el borrador del cliente:",
        error
      );
    }
  }

  void cargarBorradorCliente();

  return () => {
    active = false;
  };
}, []);

useEffect(() => {
  if (!customerDataLoaded || !customerDraftKey) return;

  try {
    sessionStorage.setItem(
      customerDraftKey,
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
  } catch (error) {
    console.error(
      "No se pudo guardar el borrador del cliente:",
      error
    );
  }

}, [
  customerDataLoaded,
  customerDraftKey,
  customerName,
  customerPhone,
  dni,
  destination,
  agency,
  address,
  selectedAdvisor,
]);



useEffect(() => {
  if (!customerDataLoaded) return;

  let active = true;

  async function autocompletarCliente() {
    try {
      const client = createClient();

      const {
        data: { user },
        error: authError,
      } = await client.auth.getUser();

      if (!active || authError || !user) return;

      const { data: profileData, error: profileError } =
        await client.rpc("get_my_customer_profile");

      if (!active || profileError || !profileData) {
        if (profileError) {
          console.error(
            "No se pudo cargar el perfil del cliente:",
            profileError
          );
        }
        return;
      }

      const profile = profileData as {
        id: string;
        full_name: string;
        phone: string;
        dni: string | null;
      };

      if (!profile.id) return;

      setCustomerName((current) =>
        current.trim()
          ? current
          : profile.full_name ?? ""
      );

      setCustomerPhone((current) =>
        current.trim()
          ? current
          : profile.phone ?? ""
      );

      setDni((current) =>
        current.trim()
          ? current
          : profile.dni ?? ""
      );

      const { data: mainAddress, error: addressError } =
        await client
          .from("customer_addresses")
          .select("destination, agency, address")
          .eq("customer_id", profile.id)
          .eq("is_default", true)
          .maybeSingle();

      if (!active) return;

      if (addressError) {
        console.error(
          "No se pudo cargar la dirección principal:",
          addressError
        );
      }

      if (mainAddress) {
        setDestination((current) =>
          current.trim()
            ? current
            : mainAddress.destination ?? ""
        );

        setAgency((current) =>
          current.trim()
            ? current
            : mainAddress.agency ?? ""
        );

        setAddress((current) =>
          current.trim()
            ? current
            : mainAddress.address ?? ""
        );
      }

      setProfileAutofilled(true);
    } catch (error) {
      console.error(
        "Error al autocompletar los datos del cliente:",
        error
      );
    }
  }

  void autocompletarCliente();

  return () => {
    active = false;
  };
}, [customerDataLoaded]);


type CompletedQuote = {
  requestKey: string;
  orderId: string;
  orderNumber: string;
  orderUrl: string;
  advisorPhone?: string;
  total?: number;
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

useEffect(() => {
  if (!cartLoaded) return;

  let activo = true;
  let consultandoStock = false;

  const normalizar = (valor: string) => {
    const codigo = String(valor || "").trim().toUpperCase();

    return /^\d{1,4}$/.test(codigo)
      ? "A" + codigo.padStart(4, "0")
      : codigo;
  };

  async function actualizarStockSilenciosamente() {
    if (consultandoStock) return;
    consultandoStock = true;
    try {
      const guardado = localStorage.getItem("anttonela_cart");
      const carrito: CartItem[] = guardado
        ? JSON.parse(guardado)
        : [];

      if (!Array.isArray(carrito) || !carrito.length) return;

      const codigos = [
        ...new Set(
          carrito
            .map((item) => normalizar(item.code))
            .filter((codigo) => /^A\d{4}$/.test(codigo))
        ),
      ];

      if (!codigos.length) return;

      const cantidades = new Map<string, number>();

      for (let i = 0; i < codigos.length; i += 150) {
        const grupo = codigos.slice(i, i + 150);

        const response = await fetch(
          `/api/erp-stock?codes=${encodeURIComponent(grupo.join(","))}`,
          {
            cache: "no-store",
            signal: AbortSignal.timeout(10000),
          }
        );

        if (!response.ok) return;

        const data = await response.json();

        for (const codigo of grupo) {
          const item = data?.items?.[codigo];

          if (
            item?.found === true &&
            Number.isSafeInteger(item.units) &&
            item.units >= 0
          ) {
            cantidades.set(codigo, item.units);
          } else if (
            item?.found === false &&
            item.units === 0
          ) {
            cantidades.set(codigo, 0);
          } else {
            return;
          }
        }
      }

      if (!activo) return;

      // Leer otra vez el carrito para no perder cambios
      // que el cliente haya realizado durante la consulta.
      const ultimoGuardado =
        localStorage.getItem("anttonela_cart");

      const carritoActual: CartItem[] = ultimoGuardado
        ? JSON.parse(ultimoGuardado)
        : [];

      if (!Array.isArray(carritoActual)) return;

      const actualizados = carritoActual.map((item) => {
        const stockReal = cantidades.get(
          normalizar(item.code)
        );

        return stockReal === undefined
          ? item
          : { ...item, stock_units: stockReal };
      });

      if (!activo) return;

      localStorage.setItem(
        "anttonela_cart",
        JSON.stringify(actualizados)
      );

      setItems(actualizados);
      const productoSinStock = actualizados.find(
  (item) =>
    Number.isSafeInteger(item.stock_units) &&
    item.quantity > item.stock_units
);

if (productoSinStock) {
  setCartMessage(
    `STOCK ACTUALIZADO\n\n` +
    `${productoSinStock.name} (${productoSinStock.code})\n` +
    `Solicitaste ${productoSinStock.quantity} unidades.\n` +
    `Disponibles ahora: ${productoSinStock.stock_units}.\n\n` +
    `Reduce la cantidad o elimina este producto ` +
    `para continuar con tu pedido.`
  );
}

    } catch (error) {
      console.error(
        "No se pudo actualizar el stock del carrito:",
        error
      );
    } finally {
      consultandoStock = false;
    }
  }

 void actualizarStockSilenciosamente();

// Consultar el stock periódicamente mientras
// el cliente tenga abierto el carrito.
const intervaloStock = window.setInterval(() => {
  if (document.visibilityState === "visible") {
    void actualizarStockSilenciosamente();
  }
}, 5000);

return () => {
  activo = false;
  window.clearInterval(intervaloStock);
};
}, [cartLoaded]);

  useEffect(() => {
    if (!cartLoaded || !items.length) return;
    const record = () => { void recordCartStage("cart"); };
    record();
    window.addEventListener(preferenceChanged, record);
    return () => window.removeEventListener(preferenceChanged, record);
  }, [cartLoaded, items.length]);

  const saveItems = (newItems: CartItem[]) => {
    if (!newItems.length) sessionStorage.removeItem(cartMetricKey);
  setItems(newItems);

  localStorage.setItem(
    "anttonela_cart",
    JSON.stringify(newItems)
  );
};


const changeQuantity = (id: string, requested: number) => {
  const product = items.find((item) => item.id === id);
  if (!product || isSubmitting) return;

  const knownStock = Number.isSafeInteger(product.stock_units)
    ? product.stock_units
    : 0;
  const upperLimit = requested > product.quantity
    ? Math.max(product.quantity, knownStock)
    : product.quantity;
  if (upperLimit < MINIMO_POR_CODIGO) return;
  const quantity = Math.max(MINIMO_POR_CODIGO, Math.min(requested, upperLimit));
  if (quantity === product.quantity) return;

  saveItems(items.map((item) => item.id === id ? { ...item, quantity } : item));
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

const canQuote =
  items.length > 0 &&
  missingUnits === 0 &&
  items.every(
    (item) =>
      Number.isSafeInteger(item.stock_units) &&
      item.stock_units >= MINIMO_POR_CODIGO &&
      item.quantity >= MINIMO_POR_CODIGO &&
      item.quantity <= item.stock_units
  );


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

if (items.some((item) => item.quantity < MINIMO_POR_CODIGO)) {
  alert(`Cada modelo debe tener mínimo ${MINIMO_POR_CODIGO} prendas.`);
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

const normalizarCodigo = (valor: string) => {
  const codigo = String(valor || "").trim().toUpperCase();

  return /^\d{1,4}$/.test(codigo)
    ? "A" + codigo.padStart(4, "0")
    : codigo;
};

// Verificar todo el carrito antes de registrar el pedido.
try {
  const codigos = [
    ...new Set(items.map((item) => normalizarCodigo(item.code))),
  ];

  if (codigos.some((codigo) => !/^A\d{4}$/.test(codigo))) {
    throw new Error("Hay códigos de producto inválidos.");
  }

  const stockActual = new Map<string, number>();

  for (let i = 0; i < codigos.length; i += 150) {
    const grupo = codigos.slice(i, i + 150);

    const response = await fetch(
      `/api/erp-stock?codes=${encodeURIComponent(grupo.join(","))}`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      }
    );

    if (!response.ok) {
      throw new Error("El ERP no respondió.");
    }

    const data = await response.json();

    for (const codigo of grupo) {
      const stock = data?.items?.[codigo];

      if (
        stock?.found !== true ||
        !Number.isSafeInteger(stock.units) ||
        stock.units < 0
      ) {
        throw new Error(
          `No se pudo verificar el stock de ${codigo}.`
        );
      }

      stockActual.set(codigo, stock.units);
    }
  }

  const actualizados = items.map((item) => ({
    ...item,
    stock_units:
      stockActual.get(normalizarCodigo(item.code)) ?? 0,
  }));

  saveItems(actualizados);

  const insuficiente = actualizados.find(
    (item) =>
      item.stock_units < MINIMO_POR_CODIGO ||
      item.quantity > item.stock_units
  );

  if (insuficiente) {
    setCartMessage(
      `${insuficiente.name} (${insuficiente.code}): ` +
      `solicitaste ${insuficiente.quantity} prendas, ` +
      `pero solo hay ${insuficiente.stock_units} disponibles. ` +
      `Corrige la cantidad para continuar.`
    );

    submittingRef.current = false;
    setIsSubmitting(false);
    return;
  }

} catch (error) {
  console.error("Verificación final del ERP:", error);

  setCartMessage(
    "No pudimos confirmar la disponibilidad de todas las prendas. " +
    "El pedido no fue registrado. Intenta nuevamente."
  );

  submittingRef.current = false;
  setIsSubmitting(false);
  return;
}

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
  order.reserved_until !== "infinity" &&
  (
    !order.reserved_until ||
    !Number.isFinite(
      new Date(order.reserved_until).getTime()
    ) ||
    new Date(order.reserved_until).getTime() <= Date.now()
  );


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



void recordCartStage("quote");

const orderUrl =
  `${window.location.origin}/pedido/${order.order_id}` +
  `?key=${encodeURIComponent(requestKey)}`;



const completedQuote = {
  requestKey,
  orderId: order.order_id,
  orderNumber: order.order_number,
  orderUrl,
  advisorPhone: advisor.phone,
  total: Number(order.total),
};

sessionStorage.setItem(
  "anttonela_completed_quote_v2",
  JSON.stringify(completedQuote)
);

 // Guardar este pedido en el historial del navegador.
 // Cada pedido conserva su propio asesor.
try {
 const {
  data: { user: historyUser },
} = await supabase.auth.getUser();

const historyKey = historyUser
  ? `anttonela_orders_v1_user_${historyUser.id}`
  : "anttonela_orders_v1_guest";

  const saved = localStorage.getItem(historyKey);
  const parsed: unknown = saved ? JSON.parse(saved) : [];

  const history: Array<{
    requestKey: string;
    orderId: string;
    orderNumber: string;
    advisorId: string;
  }> = Array.isArray(parsed) ? parsed : [];

  const newEntry = {
    requestKey,
    orderId: order.order_id,
    orderNumber: order.order_number,
    advisorId: advisor.id,
  };

  const updatedHistory = [
    newEntry,
    ...history.filter(
      (entry) => entry.orderId !== order.order_id
    ),
  ];

  localStorage.setItem(
    historyKey,
    JSON.stringify(updatedHistory)
  );

} catch (error) {
  console.error("No se pudo guardar el historial local:", error);
}

// Vincular el pedido a la cuenta, si el cliente inició sesión.
// Si falla la vinculación, conservar el pedido y su clave local.
try {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (!userError && user) {
    const { data: claimResult, error: claimError } =
      await supabase.rpc("claim_order_for_account", {
        p_order_id: order.order_id,
        p_request_key: requestKey,
      });

    if (claimError || claimResult?.success !== true) {
      console.warn(
        "El pedido se creó, pero no pudo vincularse a la cuenta."
      );
    }
  }
} catch {
  console.warn(
    "No se pudo verificar la vinculación del pedido."
  );
}


setCompletedQuote(completedQuote);
submittingRef.current = false;
setIsSubmitting(false);


const enlacePedidoAsesor =
  `https://anttonela-mayorista.vercel.app/pedido/${encodeURIComponent(order.order_id)}` +
  `?key=${encodeURIComponent(requestKey)}`;

const mensajeWhatsApp = [
  "Hola " + advisor.name + ", soy cliente de PRENDAS ANTTONELA.",
  "",
  "Acabo de registrar mi pedido " + order.order_number + ".",
  "Total: S/ " + Number(order.total).toFixed(2),
  "Estado: PENDIENTE DE PAGO.",
  "",
  "Quiero coordinar el pago de mi pedido.",
  "",
  "VER DETALLE DEL PEDIDO:",
  enlacePedidoAsesor,
].join("\n");


const enlaceWhatsApp =
  "https://wa.me/" +
  advisor.phone +
  "?text=" +
  encodeURIComponent(mensajeWhatsApp);

window.location.assign(enlaceWhatsApp);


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
  const iniciarNuevaCompra = () => {
    const confirmar = window.confirm(
      "¿Deseas iniciar una nueva compra? Tu pedido registrado se conservará en Supabase."
    );

    if (!confirmar) return;

    sessionStorage.removeItem("anttonela_pending_quote_v2");
    sessionStorage.removeItem("anttonela_completed_quote_v2");
    if (customerDraftKey) {
  sessionStorage.removeItem(customerDraftKey);
}

    localStorage.removeItem("anttonela_cart");
    sessionStorage.removeItem(cartMetricKey);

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
        background: "var(--store-backdrop)",
        padding: "64px 20px",
        color: "#30231c",
      }}
    >
      <section className="store-account-panel"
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
          ¡Tu pedido fue reservado!
        </h1>
<p style={{ lineHeight: 1.7 }}>
  Tu pedido fue registrado correctamente.
  Tus prendas están reservadas y tu pago está pendiente.
  Coordina con tu asesor por WhatsApp
  para confirmar tu compra.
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

<div
  style={{
    padding: 22,
    marginBottom: 24,
    border: "1px solid #dac9b6",
    borderRadius: 12,
    background: "#ffffff",
    textAlign: "center",
  }}
>
  <h2 style={{ fontSize: 21, marginBottom: 10 }}>
    Tu clave de recuperación
  </h2>

  <p style={{ fontSize: 13, lineHeight: 1.6 }}>
    Guarda esta clave para recuperar tu pedido
    desde otro celular o computadora.
  </p>

  <code
    style={{
      display: "block",
      padding: 14,
      margin: "14px 0",
      background: "#f2ece5",
      overflowWrap: "anywhere",
      fontSize: 14,
      userSelect: "all",
    }}
  >
    {completedQuote.requestKey}
  </code>

  <button
    type="button"
    onClick={async () => {
      const texto =
        `Pedido: ${completedQuote.orderNumber}\n` +
        `Clave privada: ${completedQuote.requestKey}`;

      try {
        await navigator.clipboard.writeText(texto);
        alert("Número y clave copiados correctamente.");
      } catch {
        window.prompt("Copia estos datos:", texto);
      }
    }}
    style={{
      width: "100%",
      padding: 15,
      background: "#30231c",
      color: "#ffffff",
      border: "none",
      borderRadius: 8,
      fontWeight: 700,
      cursor: "pointer",
    }}
  >
    COPIAR NÚMERO Y CLAVE
  </button>

  <p style={{ fontSize: 12, marginTop: 12 }}>
    Esta clave es privada. No la compartas con desconocidos.
  </p>
</div>

{completedQuote.advisorPhone && (
  <a
    href={`https://wa.me/${completedQuote.advisorPhone}?text=${encodeURIComponent(
      [
        "Hola, soy cliente de PRENDAS ANTTONELA.",
        `Acabo de registrar mi pedido ${completedQuote.orderNumber}.`,
        ...(typeof completedQuote.total === "number" &&
        Number.isFinite(completedQuote.total)
          ? [`Total: S/ ${completedQuote.total.toFixed(2)}`]
          : []),
        "Estado: PENDIENTE DE PAGO.",
"Quiero coordinar el pago de mi pedido.",
"",
"VER DETALLE DEL PEDIDO:",
`https://anttonela-mayorista.vercel.app/pedido/${encodeURIComponent(completedQuote.orderId)}?key=${encodeURIComponent(completedQuote.requestKey)}`,

      ].join("\n")
    )}`}
    target="_blank"
    rel="noopener noreferrer"
    style={{
      display: "block",
      padding: 18,
      background: "#24784d",
      color: "#ffffff",
      textDecoration: "none",
      fontWeight: 700,
      marginBottom: 12,
      textAlign: "center",
    }}
  >
    COORDINAR PAGO POR WHATSAPP
  </a>
)}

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

<Link
  href="/mis-pedidos"
  style={{
    display: "block",
    padding: 18,
    background: "#e9dfd3",
    color: "#30231c",
    textDecoration: "none",
    fontWeight: 700,
    marginBottom: 12,
    textAlign: "center",
  }}
>
  MIS PEDIDOS
</Link>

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
      <StoreHeader />
      <WholesalePriceNotice />

      <section className="cart-container">
        <Link href="/catalogo" className={styles.keepShopping}>← Seguir comprando</Link>
        <p className="cart-eyebrow">
          PEDIDO MAYORISTA
        </p>

        <h1>Tu carrito</h1>

        {items.length > 0 && (
          <div className={styles.quoteProgress}>
            <label htmlFor="quote-progress">Mínimo mayorista de {MINIMO_POR_PEDIDO} prendas</label>
            <progress id="quote-progress" max={MINIMO_POR_PEDIDO} value={Math.min(totalUnits, MINIMO_POR_PEDIDO)} />
            <span>{missingUnits > 0 ? `Faltan ${missingUnits} prendas para llegar al mínimo` : "Mínimo del pedido alcanzado"}</span>
          </div>
        )}
        <p>
          
{totalUnits} unidades seleccionadas
{missingUnits > 0 && (
  <span style={{ color: "#a33b32", marginLeft: 8 }}>
    · Te faltan {missingUnits} para completar las 12 prendas.
  </span>
)}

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
      onClick={() => changeQuantity(item.id, item.quantity - 1)}
      disabled={isSubmitting || item.quantity <= MINIMO_POR_CODIGO}
    >
      −
    </button>

    <QuantityInput
      value={item.quantity}
      label={`Cantidad de ${item.name}`}
      disabled={isSubmitting}
      onCommit={(quantity) => changeQuantity(item.id, quantity)}
    />

    <button
      type="button"
      onClick={() => changeQuantity(item.id, item.quantity + 1)}
      disabled={isSubmitting || !Number.isSafeInteger(item.stock_units) || item.quantity >= item.stock_units}
    >
      +
    </button>

  
    <small>unidades</small>
  </div>

  {(!Number.isSafeInteger(item.stock_units) ||
    item.stock_units < MINIMO_POR_CODIGO ||
    item.quantity > item.stock_units ||
    item.quantity < MINIMO_POR_CODIGO) && (
    <small
      role="alert"
      style={{
        display: "block",
        marginTop: 10,
        fontSize: 12,
        fontWeight: 600,
        color: "#b45309",
      }}
    >
      {!Number.isSafeInteger(item.stock_units)
        ? "No se pudo verificar la disponibilidad."
        : item.stock_units === 0
          ? "Producto agotado."
          : item.stock_units < MINIMO_POR_CODIGO
            ? `No alcanza el mínimo de ${MINIMO_POR_CODIGO} unidades.`
            : item.quantity < MINIMO_POR_CODIGO
              ? `Ajusta la cantidad a un mínimo de ${MINIMO_POR_CODIGO} unidades.`
              : `Solo hay ${item.stock_units} unidades. Reduce tu cantidad.`}
    </small>
  )}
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
            {canQuote && (
  <div className="cart-customer-data">
  <p className="cart-customer-eyebrow">DATOS DEL CLIENTE</p>

{profileAutofilled && (
  <p
    role="status"
    style={{
      padding: "12px 15px",
      background: "#eef6ef",
      color: "#27633d",
      marginBottom: 18,
      fontSize: 14,
      lineHeight: 1.6,
    }}
  >
    Tus datos guardados están disponibles.
    Revisa la información antes de solicitar
    tu cotización.
    {" "}
    <Link href="/mi-cuenta">
      Editar mi perfil
    </Link>
    {" · "}
    <Link href="/mis-direcciones">
      Mis direcciones
    </Link>
  </p>
)}

  <h2>Datos para el envío</h2>
  <p>Para cotizar puedes completar tus datos y continuar sin crear una cuenta.</p>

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
)}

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
      <StoreFooter />
    </main>
  );
}
