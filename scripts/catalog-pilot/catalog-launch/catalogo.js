const search = document.querySelector("#buscar");
const category = document.querySelector("#categoria");
const results = document.querySelector("#resultados");
const empty = document.querySelector("#vacio");
const STOCK_ENDPOINT = "/api/stock";
const requestedCodes = new Set(
  (new URLSearchParams(window.location.hash.slice(1)).get("pedido") ?? "").split(",").filter(Boolean)
);
const normalize = (value) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const stockUnits = (value) => {
  const units = Number(value);
  return Number.isFinite(units) ? Math.max(0, Math.floor(units)) : 0;
};
const cards = [...document.querySelectorAll(".card")].map((element) => {
  const status = document.createElement("p");
  status.className = "stock-status stock-status--loading";
  status.textContent = "Consultando disponibilidad…";
  element.querySelector(".precio")?.insertAdjacentElement("afterend", status);

  return {
    element,
    text: normalize(element.dataset.busqueda),
    category: element.dataset.categoria,
    code: (() => { const c = element.querySelector(".codigo").textContent.replace(/^Código\s+/, "").trim().toUpperCase(); return /^\d{3,4}$/.test(c) ? "A" + c.padStart(4, "0") : c; })(),
    status,
    contact: element.querySelector(".asesores"),
    quoteButton: null,
    availableUnits: 0,
  };
});

function setStockState(card, state, availableUnits = 0) {
  const messages = {
    loading: "Consultando disponibilidad…",
    available: "Disponible online",
    soldout: "Agotado",
    unknown: "Disponibilidad por confirmar",
  };

  card.element.dataset.stockState = state;
  card.availableUnits = state === "available" ? stockUnits(availableUnits) : 0;
  card.element.classList.toggle("card--agotado", state === "soldout");
  card.status.className = `stock-status stock-status--${state}`;
  card.status.textContent = messages[state];

  // Solo se puede consultar o añadir a la cotización si la columna T confirma stock.
  if (card.contact) card.contact.hidden = state !== "available";
  if (card.quoteButton) card.quoteButton.hidden = state !== "available";

  // Si la hoja cambia mientras el carrito está abierto, se valida de nuevo antes de enviar.
  if (quote.has(card.code)) {
    quote.get(card.code).availableUnits = card.availableUnits;
    updateQuote();
  }
}

async function loadStock() {
  const codes = [...new Set(cards.map(card => card.code).filter(code => /^A\d{4}$/.test(code)))];
  cards.forEach((card) => setStockState(card, "loading"));

  if (codes.length === 0) {
    cards.forEach((card) => setStockState(card, "unknown"));
    return;
  }

  try {
    const query = new URLSearchParams({ codes: codes.join(",") });
    const response = await fetch(`${STOCK_ENDPOINT}?${query}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!response.ok) throw new Error("Stock unavailable");

    const payload = await response.json();
    if (!payload || typeof payload.items !== "object" || payload.items === null) {
      throw new Error("Unexpected stock response");
    }

    for (const card of cards) {
      const item = payload.items[card.code];
      if (item?.found === true && Number.isFinite(Number(item.units))) {
        const units = stockUnits(item.units);
        setStockState(card, units > 0 ? "available" : "soldout", units);
      } else {
        setStockState(card, "unknown");
      }
    }
  } catch {
    cards.forEach((card) => setStockState(card, "unknown"));
  }
}

function filterCatalog() {
  const query = normalize(search.value.trim());
  const selectedCategory = category.value;
  let count = 0;
  for (const card of cards) {
    const visible = requestedCodes.size
      ? requestedCodes.has(card.code)
      : card.text.includes(query) && (!selectedCategory || card.category === selectedCategory);
    card.element.hidden = !visible;
    if (visible) count++;
  }
  results.textContent = `${count} ${count === 1 ? "producto" : "productos"}`;
  empty.hidden = count !== 0;
}

search.addEventListener("input", filterCatalog);
category.addEventListener("change", filterCatalog);
document.querySelector("#filtros").hidden = requestedCodes.size > 0;
if (requestedCodes.size) {
  document.body.classList.add("vista-pedido");
  document.querySelector("#titulo").textContent = "Fotos de tu pedido";
  document.querySelector(".intro > p:not(.tipo)").textContent = "Pulsa una prenda para ver las fotos de su código.";
  document.querySelector("#volver-catalogo").hidden = false;
  empty.textContent = "Estas prendas ya no aparecen en el catálogo.";
}
filterCatalog();

const galleryDialog = document.querySelector("#galeria");
const galleryPhoto = document.querySelector("#galeria-foto");
const galleryTitle = document.querySelector("#galeria-titulo");
const galleryCode = document.querySelector("#galeria-codigo");
const galleryCount = document.querySelector("#galeria-contador");
const galleryThumbs = document.querySelector("#galeria-miniaturas");
let galleryPhotos = [];
let galleryIndex = 0;

function showPhoto(index) {
  galleryIndex = (index + galleryPhotos.length) % galleryPhotos.length;
  galleryPhoto.src = "./fotos/" + galleryPhotos[galleryIndex];
  galleryPhoto.alt = `${galleryTitle.textContent}, foto ${galleryIndex + 1}`;
  galleryCount.textContent = `${galleryIndex + 1} de ${galleryPhotos.length}`;
  for (const [index, button] of [...galleryThumbs.children].entries()) {
    button.setAttribute("aria-pressed", String(index === galleryIndex));
  }
}

function openGallery(card) {
  galleryPhotos = card.dataset.fotos.split(" ").filter(Boolean);
  if (!galleryPhotos.length) return;
  galleryTitle.textContent = card.querySelector("h2").textContent;
  galleryCode.textContent = card.querySelector(".codigo").textContent;
  document.querySelector("#galeria-controles").hidden = galleryPhotos.length < 2;
  galleryThumbs.hidden = galleryPhotos.length < 2;
  galleryThumbs.replaceChildren(...(galleryPhotos.length < 2 ? [] : galleryPhotos.map((photo, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", `Ver foto ${index + 1}`);
    const image = document.createElement("img");
    image.alt = "";
    image.loading = "lazy";
    image.src = "./fotos/" + photo;
    button.append(image);
    button.addEventListener("click", () => showPhoto(index));
    return button;
  })));
  showPhoto(0);
  card.querySelector(".abrir-galeria").focus();
  galleryDialog.showModal();
}

document.querySelector(".productos").addEventListener("click", (event) => {
  if (event.target.closest("details, a, .agregar-cotizacion, .ver-detalles")) return;
  const card = event.target.closest(".card");
  if (card) openGallery(card);
});

const quoteDialog = document.querySelector("#cotizacion");
const quoteButton = document.querySelector("#ver-cotizacion");
const quoteList = document.querySelector("#cotizacion-lista");
const quoteAdvisors = document.querySelector("#cotizacion-asesores");
const quoteStatus = document.querySelector("#cotizacion-estado");
const quoteAmounts = document.querySelector("#cotizacion-importes");
const minimumPerCode = 3;
const minimumCombined = 12;
const quote = new Map();
const sellers = cards[0]?.element.querySelectorAll(".opciones-asesor a") ?? [];
const quoteLinks = [...sellers].map((seller) => seller.cloneNode(true));
quoteAdvisors.replaceChildren(...quoteLinks);

function formatSoles(cents) {
  return `S/ ${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}

function unitPrice({ price, quantity }) {
  return price + (quantity < minimumCombined ? 50n : 0n);
}

function maximumForQuoteItem(item) {
  return stockUnits(item.availableUnits);
}

function updateQuote() {
  const items = [...quote.values()];
  const total = items.reduce((sum, item) => sum + (item.quantity ?? 0), 0);
  const combined = items.length > 1;
  const stockExceeded = items.find(({ quantity, availableUnits }) =>
    Number.isSafeInteger(quantity) && quantity > stockUnits(availableUnits)
  );
  const invalid = items.some((item) => {
    const { quantity } = item;
    return !Number.isSafeInteger(quantity) || quantity < 1 ||
      quantity > maximumForQuoteItem(item) ||
      (combined ? quantity < minimumPerCode : quantity < minimumCombined);
  });
  const missing = items.length ? Math.max(0, minimumCombined - total) : 0;
  const canSend = items.length > 0 && !invalid && missing === 0 && !stockExceeded && items.every(item => item.availableUnits > 0);
  const priced = items.filter(({ price }) => price !== null);
  const amount = invalid ? 0n : priced.reduce(
    (sum, item) => sum + unitPrice(item) * BigInt(item.quantity),
    0n
  );
  const amountLabel = invalid ? "Corrige las cantidades para calcular el total."
    : priced.length === 0 ? "Total pendiente de confirmar."
    : priced.length < items.length ? `Subtotal con precio publicado: ${formatSoles(amount)}. Hay precios por confirmar.`
    : `Total estimado: ${formatSoles(amount)}`;
  quoteAmounts.textContent = amountLabel;
  quoteAmounts.hidden = items.length === 0;
  for (const [index, row] of [...quoteList.children].entries()) {
    const item = items[index];
    if (!item) continue;
    const subtotal = row.querySelector(".cotizacion-subtotal");
    if (subtotal) {
      subtotal.textContent = item.price === null ? "Precio por confirmar"
        : invalid ? "" : `${formatSoles(unitPrice(item))} c/u · ${formatSoles(unitPrice(item) * BigInt(item.quantity))}`;
    }
  }
  quoteButton.hidden = quote.size === 0;
  quoteButton.textContent = `Ver cotización (${quote.size})`;
  document.querySelector("#cotizacion-vacia").hidden = quote.size > 0;
  document.querySelector("#cotizacion-envio").hidden = !canSend;
  quoteStatus.hidden = items.length === 0;
  quoteStatus.textContent = stockExceeded
    ? `Solo hay ${stockUnits(stockExceeded.availableUnits)} ${stockUnits(stockExceeded.availableUnits) === 1 ? "unidad disponible" : "unidades disponibles"} de ${stockExceeded.code}.`
    : invalid
    ? combined ? "Cada código debe tener al menos 3 unidades." : "Pedido de un solo código: mínimo 12 unidades."
    : missing > 0
      ? `Total: ${total} de 12 prendas. ${missing === 1 ? "Falta 1 prenda" : `Faltan ${missing} prendas`} para enviar.`
      : `Total: ${total} prendas.`;
  if (!canSend) {
    for (const link of quoteLinks) link.removeAttribute("href");
    return;
  }
  if (!combined) {
    const { sellerLinks, quantity } = items[0];
    for (const [index, link] of quoteLinks.entries()) {
      const url = new URL(sellerLinks[index].href);
      const message = url.searchParams.get("text").replace(
        /^(\*Código:\* .+)$/m,
        (_, code) => `${code}\n*Cantidad solicitada:* ${quantity} ${quantity === 1 ? "unidad" : "unidades"}\n${amountLabel}`
      );
      url.searchParams.set("text", message);
      link.href = url.href;
    }
    return;
  }
  const gallery = new URL("https://catalogo-anttonela.pages.dev/");
  gallery.hash = new URLSearchParams({ pedido: items.map(({ code }) => code).join(",") }).toString();
  const message = [
    "Hola, me interesa cotizar este pedido mayorista de Prendas Anttonela:",
    "",
    ...items.map((item) => {
      const { code, name, quantity, price } = item;
      const subtotal = price === null ? "precio por confirmar" : formatSoles(unitPrice(item) * BigInt(quantity));
      return `• ${code} · ${name} · ${quantity} und. · ${subtotal}`;
    }),
    "",
    `*Total:* ${total} prendas`,
    amountLabel,
    "Precio mayorista desde 12 unidades por código. De 3 a 11, se suman S/ 0.50 por prenda.",
    "",
    `*Fotos del pedido:* ${gallery.href}`,
    "",
    "¿Qué tallas y colores tienen disponibles? ¿Me confirman el stock y las condiciones mayoristas, por favor?",
  ].join("\n");
  for (const [index, link] of quoteLinks.entries()) {
    const url = new URL(sellers[index].href);
    url.searchParams.set("text", message);
    link.href = url.href;
  }
}

function renderQuote() {
  quoteList.replaceChildren(...[...quote.values()].map((item) => {
    const row = document.createElement("div");
    row.className = "cotizacion-prenda";
    const product = document.createElement("strong");
    product.textContent = `${item.code} · ${item.name}`;
    const label = document.createElement("label");
    const combined = quote.size > 1;
    const maximum = maximumForQuoteItem(item);
    label.textContent = combined ? `Unidades (mín. 3 · máx. ${maximum})` : `Unidades (mín. 12 · máx. ${maximum})`;
    const units = document.createElement("input");
    units.type = "number";
    units.min = String(combined ? minimumPerCode : minimumCombined);
    units.max = String(maximum);
    units.step = "1";
    units.value = item.quantity == null ? "" : String(item.quantity);
    units.setAttribute("aria-label", `Unidades de ${item.code}`);
    units.addEventListener("input", () => {
      const value = units.valueAsNumber;
      item.quantity = Number.isFinite(value) ? value : null;
      updateQuote();
    });
    label.append(units);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Quitar";
    remove.setAttribute("aria-label", `Quitar ${item.code} de la cotización`);
    remove.addEventListener("click", () => {
      quote.delete(item.code);
      item.button.textContent = "Añadir a mi cotización";
      renderQuote();
      quoteDialog.querySelector("button").focus();
    });
    const subtotal = document.createElement("p");
    subtotal.className = "codigo cotizacion-subtotal";
    row.append(product, label, remove, subtotal);
    return row;
  }));
  updateQuote();
}

for (const card of cards) {
  const { element } = card;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "agregar-cotizacion";
  button.textContent = "Añadir a mi cotización";
  const code = card.code;
  const name = element.querySelector("h2").textContent;
  const publishedPrice = element.querySelector(".precio").textContent.match(/^S\/\s*(\d+)\.(\d{2})\b/);
  const price = publishedPrice ? BigInt(publishedPrice[1] + publishedPrice[2]) : null;
  const sellerLinks = element.querySelectorAll(".opciones-asesor a");
  button.addEventListener("click", () => {
    if (!quote.has(code)) {
      quote.set(code, {
        code,
        name,
        sellerLinks,
        price,
        quantity: quote.size === 0 ? minimumCombined : minimumPerCode,
        availableUnits: card.availableUnits,
        button,
      });
      button.textContent = "En mi cotización";
      updateQuote();
      return;
    }
    renderQuote();
    quoteDialog.showModal();
  });
  element.querySelector(".datos").append(button);
  card.quoteButton = button;
}

// Verificar existencias reales otra vez antes de abrir WhatsApp.
// Si la consulta falla, el envio se cancela y el usuario conserva su cotizacion.
let verifyingQuote = false;
quoteAdvisors.addEventListener("click", async (event) => {
  const link = event.target.closest("a");
  if (!link || !quoteAdvisors.contains(link)) return;
  event.preventDefault();
  if (verifyingQuote || !link.href || quote.size === 0) return;
  verifyingQuote = true;
  quoteStatus.hidden = false;
  quoteStatus.textContent = "Verificando disponibilidad actual...";
  const advisorIndex = quoteLinks.indexOf(link);
  try {
    const codes = [...quote.keys()];
    const query = new URLSearchParams({ codes: codes.join(",") });
    const response = await fetch(`${STOCK_ENDPOINT}?${query}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!response.ok) throw new Error("No se pudo consultar el inventario.");
    const payload = await response.json();
    if (!payload?.items || typeof payload.items !== "object") throw new Error("Respuesta invalida.");
    for (const card of cards) {
      if (!quote.has(card.code)) continue;
      const item = payload.items[card.code];
      if (item?.found === true && Number.isFinite(Number(item.units))) {
        const units = stockUnits(item.units);
        setStockState(card, units > 0 ? "available" : "soldout", units);
      } else {
        setStockState(card, "unknown");
      }
    }
    updateQuote();
    const invalidItem = [...quote.values()].find(item =>
      !Number.isSafeInteger(item.quantity) || item.quantity > stockUnits(item.availableUnits) ||
      item.availableUnits <= 0 || item.quantity < (quote.size > 1 ? minimumPerCode : minimumCombined)
    );
    const total = [...quote.values()].reduce((sum, item) => sum + (item.quantity || 0), 0);
    if (invalidItem || total < minimumCombined) {
      if (invalidItem?.availableUnits === 0) quoteStatus.textContent = `El codigo ${invalidItem.code} esta agotado o sin stock confirmado.`;
      return;
    }
    const validLink = quoteLinks[advisorIndex];
    if (validLink?.hasAttribute("href")) {
      window.location.assign(validLink.href);
    }
  } catch {
    for (const card of cards) {
      if (quote.has(card.code)) setStockState(card, "unknown");
    }
    quoteStatus.hidden = false;
    quoteStatus.textContent = "No se pudo verificar el stock. Intenta nuevamente.";
  } finally {
    verifyingQuote = false;
  }
});

quoteButton.addEventListener("click", () => {
  renderQuote();
  quoteDialog.showModal();
});
document.querySelector("#foto-anterior").addEventListener("click", () => showPhoto(galleryIndex - 1));
document.querySelector("#foto-siguiente").addEventListener("click", () => showPhoto(galleryIndex + 1));
galleryDialog.addEventListener("keydown", (event) => {
  if (galleryPhotos.length < 2) return;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    showPhoto(galleryIndex + (event.key === "ArrowLeft" ? -1 : 1));
  }
});

// Se ejecuta al final para que también controle los botones del carrito.
const detallesDialog = document.createElement("dialog");
detallesDialog.id = "detalles-prenda";
detallesDialog.setAttribute("aria-labelledby", "detalle-nombre");
detallesDialog.innerHTML = `
  <div class="detalle-cabecera">
    <strong>PRENDAS ANTTONELA · DETALLES</strong>
    <form method="dialog"><button type="submit">Cerrar</button></form>
  </div>
  <img id="detalle-foto" alt="" hidden>
  <div id="detalle-miniaturas"></div>
  <p id="detalle-codigo" class="codigo"></p>
  <h2 id="detalle-nombre"></h2>
  <p id="detalle-precio" class="precio"></p>
  <div class="detalle-datos">
    <p><strong>Tela / composición</strong><span id="detalle-tela"></span></p>
    <p><strong>Disponibilidad</strong><span id="detalle-stock"></span></p>
  </div>
  <p class="detalle-etiqueta">DESCRIPCIÓN</p>
  <p id="detalle-descripcion"></p>
`;
document.body.append(detallesDialog);

for (const card of cards) {
  const verDetalles = document.createElement("button");
  verDetalles.type = "button";
  verDetalles.className = "ver-detalles";
  verDetalles.textContent = "Ver detalles";

  verDetalles.addEventListener("click", () => {
    const element = card.element;
    const ponerTexto = (id, value) => {
      document.getElementById(id).textContent = value;
    };

    ponerTexto("detalle-codigo", "Código " + card.code);
    ponerTexto("detalle-nombre", element.querySelector("h2").textContent);
    ponerTexto("detalle-precio", element.querySelector(".precio").textContent);
    ponerTexto("detalle-tela", element.dataset.tela?.trim() || "No especificada");
    ponerTexto("detalle-descripcion", element.dataset.descripcion?.trim() || "Sin descripción");

    const state = element.dataset.stockState;
    ponerTexto("detalle-stock",
      state === "available" ? `${card.availableUnits} unidades` :
      state === "soldout" ? "Agotado" : "Disponibilidad por confirmar"
    );

    const fotos = (element.dataset.fotos || "").split(/\s+/).filter(Boolean);
    const fotoPrincipal = document.getElementById("detalle-foto");
    const miniaturas = document.getElementById("detalle-miniaturas");
    miniaturas.replaceChildren();

    fotoPrincipal.hidden = !fotos.length;
    if (fotos.length) {
      fotoPrincipal.src = "./fotos/" + fotos[0];
      fotoPrincipal.alt = element.querySelector("h2").textContent;
    } else {
      fotoPrincipal.removeAttribute("src");
    }

    for (const foto of fotos) {
      const miniatura = document.createElement("button");
      miniatura.type = "button";
      const imagen = document.createElement("img");
      imagen.src = "./fotos/" + foto;
      imagen.alt = "Ver otra fotografía";
      miniatura.append(imagen);
      miniatura.addEventListener("click", () => {
        fotoPrincipal.src = imagen.src;
      });
      miniaturas.append(miniatura);
    }

    detallesDialog.showModal();
  });

  card.element.querySelector(".datos").append(verDetalles);
}
loadStock();