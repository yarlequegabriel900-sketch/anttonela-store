const search = document.querySelector("#buscar");
const category = document.querySelector("#categoria");
const results = document.querySelector("#resultados");
const empty = document.querySelector("#vacio");
const requestedCodes = new Set(
  (new URLSearchParams(window.location.hash.slice(1)).get("pedido") ?? "").split(",").filter(Boolean)
);
const normalize = (value) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const cards = [...document.querySelectorAll(".card")].map((element) => ({
  element,
  text: normalize(element.dataset.busqueda),
  category: element.dataset.categoria,
  code: element.querySelector(".codigo").textContent.replace(/^Código\s+/, ""),
}));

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
const maximumPerCode = 12;
const minimumCombined = 12;
const embalajeTraslado = 600n;
const quote = new Map();
// Stock en tiempo real, solo lectura de /api/stock (Entradas!H y Entradas!T).
const STOCK_ENDPOINT = "/api/stock";
const normalizarCodigoStock = (value) => {
  const c = String(value ?? "").trim().toUpperCase();
  return /^\d{3,4}$/.test(c) ? "A" + c.padStart(4, "0") : c;
};
for (const card of cards) {
  card.code = normalizarCodigoStock(card.code);
  card.availableUnits = 0;
  card.stockVerified = false;
  card.stockRevision = 0;
  const status = document.createElement("p");
  status.className = "stock-status stock-status--loading";
  status.textContent = "Consultando disponibilidad…";
  card.stockLabel = status;
  card.element.querySelector(".precio").insertAdjacentElement("afterend", status);
}
function aplicarStock(card, estado, unidades = 0) {
  card.stockVerified = estado === "available" || estado === "soldout";
  card.availableUnits = card.stockVerified ? unidades : 0;
  card.element.dataset.stockState = estado;
  card.element.classList.toggle("card--agotado", estado === "soldout");
  card.stockLabel.className = "stock-status stock-status--" + estado;
  card.stockLabel.textContent = estado === "loading" ? "Consultando disponibilidad…"
    : estado === "available" ? "Disponible online"
    : estado === "soldout" ? "Agotado" : "Disponibilidad por confirmar";
  const asesores = card.element.querySelector(".asesores");
  if (asesores) asesores.hidden = true;
  if (card.quoteButton) card.quoteButton.hidden = estado !== "available";
  const item = quote.get(card.code);
  if (item) {
    item.availableUnits = card.availableUnits;
    item.stockVerified = card.stockVerified;
    updateQuote();
  }
}
async function actualizarStock(codigos) {
  const validos = [...new Set(codigos.map(normalizarCodigoStock))]
    .filter(code => /^A\d{4}$/.test(code));
  const seleccionadas = cards.filter(card => validos.includes(card.code));
  const revisiones = new Map();
  for (const card of seleccionadas) {
    card.stockRevision += 1;
    revisiones.set(card.code, card.stockRevision);
    aplicarStock(card, "loading");
  }
  if (!validos.length) return false;
  try {
    const items = {};
    for (let i = 0; i < validos.length; i += 120) {
      const lote = validos.slice(i, i + 120);
      const params = new URLSearchParams({ codes: lote.join(",") });
      const respuesta = await fetch(`${STOCK_ENDPOINT}?${params}`, {
        headers: { Accept: "application/json" }, cache: "no-store", credentials: "same-origin"
      });
      if (!respuesta.ok) throw new Error("API de stock no disponible");
      const data = await respuesta.json();
      if (!data || typeof data.items !== "object" || !data.items) throw new Error("Stock invalido");
      Object.assign(items, data.items);
    }
    for (const card of seleccionadas) {
      if (card.stockRevision !== revisiones.get(card.code)) continue;
      const item = items[card.code];
      const unidades = Number(item?.units);
      aplicarStock(card,
        item?.found === true && Number.isSafeInteger(unidades) && unidades >= 0
          ? (unidades > 0 ? "available" : "soldout") : "unknown",
        Number.isSafeInteger(unidades) && unidades >= 0 ? unidades : 0);
    }
    return seleccionadas.length > 0 && seleccionadas.every(card => card.stockVerified);
  } catch (error) {
    for (const card of seleccionadas) {
      if (card.stockRevision === revisiones.get(card.code)) aplicarStock(card, "unknown");
    }
    return false;
  }
}
const sellers = cards[0]?.element.querySelectorAll(".opciones-asesor a") ?? [];
const quoteLinks = [...sellers].map(seller => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "enviar-cotizacion";
  button.textContent = seller.textContent;
  button.disabled = true;
  return button;
});
quoteAdvisors.replaceChildren(...quoteLinks);

function formatSoles(cents) {
  return `S/ ${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}

function unitPrice({ price, quantity }) {
  return price + (quantity < minimumCombined ? 50n : 0n);
}

function updateQuote() {
  const items = [...quote.values()];
  const total = items.reduce((sum, item) => sum + (item.quantity ?? 0), 0);
  const combined = items.length > 1;
  const invalid = items.some(({ quantity }) =>
    !Number.isSafeInteger(quantity) || quantity < 1 ||
    (combined && (quantity < minimumPerCode || quantity > maximumPerCode))
  );
  const missing = items.length ? Math.max(0, minimumCombined - total) : 0;
  const sinConfirmar = items.find(item => !item.stockVerified);
  const stockInsuficiente = items.find(item => item.stockVerified && item.quantity > item.availableUnits);
  const canSend = items.length > 0 && !invalid && missing === 0 && !sinConfirmar && !stockInsuficiente;
  const priced = items.filter(({ price }) => price !== null);
  const amount = invalid ? 0n : priced.reduce(
    (sum, item) => sum + unitPrice(item) * BigInt(item.quantity),
    0n
  );
  const complete = priced.length === items.length;
  if (invalid) {
    quoteAmounts.textContent = "Corrige las cantidades para calcular el total.";
  } else {
    const lines = [
      (complete ? "Subtotal prendas: " : "Subtotal con precio publicado: ") + formatSoles(amount),
      "Embalaje y traslado: " + formatSoles(embalajeTraslado),
      complete ? "Total estimado: " + formatSoles(amount + embalajeTraslado) : "Total pendiente de confirmar."
    ];
    quoteAmounts.replaceChildren(...lines.flatMap((line, i) =>
      i ? [document.createElement("br"), document.createTextNode(line)] : [document.createTextNode(line)]
    ));
  }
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
  for (const [index, row] of [...quoteList.children].entries()) {
    const item = items[index];
    if (!item) continue;
    const linea = row.querySelector(".cotizacion-stock");
    if (linea) linea.textContent = !item.stockVerified ? "Stock Entradas!T: sin confirmar"
      : item.availableUnits === 0 ? "Stock Entradas!T: agotado"
      : `Stock Entradas!T: ${item.availableUnits} unidades disponibles`;
    const input = row.querySelector('input[type="number"]');
    if (input) {
      if (item.stockVerified) input.max = String(Math.min(items.length > 1 ? maximumPerCode : Number.MAX_SAFE_INTEGER, item.availableUnits));
      else if (items.length > 1) input.max = String(maximumPerCode);
      else input.removeAttribute("max");
    }
  }
  quoteButton.hidden = quote.size === 0;
  quoteButton.textContent = `Ver cotización (${quote.size})`;
  document.querySelector("#cotizacion-vacia").hidden = quote.size > 0;
  document.querySelector("#cotizacion-envio").hidden = !canSend;
  quoteStatus.hidden = items.length === 0;
  quoteStatus.textContent = invalid
    ? combined ? "Elige entre 3 y 12 unidades por código." : "Indica una cantidad de al menos una unidad."
    : missing > 0
      ? `Total: ${total} de 12 prendas. ${missing === 1 ? "Falta 1 prenda" : `Faltan ${missing} prendas`} para enviar.`
      : `Total: ${total} prendas.`;
  if (sinConfirmar) quoteStatus.textContent += ` ${sinConfirmar.code}: stock sin confirmar. No se puede enviar.`;
  else if (stockInsuficiente) quoteStatus.textContent += ` ${stockInsuficiente.code}: solicitaste ${stockInsuficiente.quantity} y solo hay ${stockInsuficiente.availableUnits} unidades.`;
  for (const button of quoteLinks) button.disabled = !canSend || validandoEnvio;
}

function renderQuote() {
  quoteList.replaceChildren(...[...quote.values()].map((item) => {
    const row = document.createElement("div");
    row.className = "cotizacion-prenda";
    const product = document.createElement("strong");
    product.textContent = `${item.code} · ${item.name}`;
    const productInfo = document.createElement("div");
    const stockLine = document.createElement("p");
    stockLine.className = "cotizacion-stock";
    productInfo.append(product, stockLine);
    const label = document.createElement("label");
    const combined = quote.size > 1;
    label.textContent = combined ? "Unidades (3–12)" : "Unidades (mín. 12)";
    const units = document.createElement("input");
    units.type = "number";
    units.min = String(combined ? minimumPerCode : minimumCombined);
    if (combined) units.max = String(maximumPerCode);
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
    row.append(productInfo, label, remove, subtotal);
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
      quote.set(code, { code, name, sellerLinks, price, quantity: minimumPerCode, button, availableUnits: card.availableUnits, stockVerified: card.stockVerified });
      button.textContent = "En mi cotización";
      updateQuote();
      actualizarStock([code]);
      return;
    }
    renderQuote();
    quoteDialog.showModal();
    actualizarStock([...quote.keys()]);
  });
  element.querySelector(".datos").append(button);
  card.quoteButton = button;
  button.hidden = !card.stockVerified || card.availableUnits === 0;
}

// Evita enviar cotizaciones sin confirmar el stock de Entradas!T.
let validandoEnvio = false;
const snapshotCotizacion = () => [...quote.values()].map(({ code, quantity }) => ({ code, quantity }));
const dineroCotizacion = amount => formatSoles(BigInt(amount));
quoteAdvisors.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  const index = quoteLinks.indexOf(button);
  if (index < 0) return;
  event.preventDefault();
  if (validandoEnvio || button.disabled || quote.size === 0) return;
  const selected = snapshotCotizacion();
  const fingerprint = JSON.stringify(selected);
  validandoEnvio = true;
  for (const item of quoteLinks) item.disabled = true;
  quoteStatus.hidden = false;
  quoteStatus.textContent = "Verificando Entradas T y calculando la cotización segura…";
  let errorMessage = "";
  try {
    const response = await fetch("/api/cotizacion", {
      method: "POST", cache: "no-store", credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ items: selected })
    });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 409) await actualizarStock(selected.map(item => item.code));
      throw new Error(data.error || "No se pudo verificar la cotización.");
    }
    if (fingerprint !== JSON.stringify(snapshotCotizacion())) {
      throw new Error("La cotización cambió. Revisa las cantidades y vuelve a enviar.");
    }
    if (!Array.isArray(data.rows) || data.rows.length !== selected.length || data.fee !== 600 ||
        data.rows.some((row, i) => row.code !== selected[i].code || row.quantity !== selected[i].quantity ||
          (row.basePrice === null ? quote.get(row.code).price !== null :
            quote.get(row.code).price !== BigInt(row.basePrice)))) {
      throw new Error("El catálogo cambió. Recarga la página y revisa tu cotización.");
    }
    const verificable = new URL(data.verification);
    if (verificable.origin !== location.origin || verificable.pathname !== "/api/cotizacion") {
      throw new Error("No se pudo generar el enlace verificable.");
    }
    const gallery = new URL("/", location.origin);
    gallery.hash = new URLSearchParams({ pedido: selected.map(({ code }) => code).join(",") }).toString();
    const message = [
      "Hola, quiero continuar con esta cotización mayorista de Prendas Anttonela:",
      "",
      ...data.rows.map(row => "• " + row.code + " · " + row.name + " · " + row.quantity + " und. · " +
        (row.unitPrice === null ? "Precio por confirmar" : dineroCotizacion(row.unitPrice * row.quantity))),
      "",
      "*Total:* " + data.units + " prendas",
      "*Subtotal" + (data.pending ? " conocido" : " prendas") + ":* " + dineroCotizacion(data.subtotal),
      "*Embalaje y traslado:* " + dineroCotizacion(data.fee),
      "*Total estimado:* " + (data.total === null ? "Pendiente de confirmar" : dineroCotizacion(data.total)),
      "",
      "Tallas y colores surtidos. Precio mayorista desde 12 unidades por código; de 3 a 11, recargo de S/ 0.50 por prenda.",
      "Cotización estimada, no constituye una reserva.",
      "",
      "*Cotización verificable (importes originales):* " + verificable.href,
      "*Fotos del pedido:* " + gallery.href,
      "",
      "Deseo continuar con mi pedido. Gracias."
    ].join("\n");
    const url = new URL(sellers[index].href);
    url.searchParams.set("text", message);
    window.location.assign(url.href);
  } catch (err) {
    errorMessage = err instanceof Error ? err.message : "No se pudo generar la cotización.";
  } finally {
    validandoEnvio = false;
    updateQuote();
    if (errorMessage) {
      quoteStatus.hidden = false;
      quoteStatus.textContent = errorMessage;
    }
  }
}, true);
quoteButton.addEventListener("click", () => {
  renderQuote();
  quoteDialog.showModal();
  actualizarStock([...quote.keys()]);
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

// Ver detalles: ventana informativa, independiente de la galeria y el carrito.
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
let detalleConsulta = 0;
for (const card of cards) {
  const verDetalles = document.createElement("button");
  verDetalles.type = "button";
  verDetalles.className = "ver-detalles";
  verDetalles.textContent = "Ver detalles";
  verDetalles.addEventListener("click", async () => {
    const consulta = ++detalleConsulta;
    const element = card.element;
    const poner = (id, value) => { document.getElementById(id).textContent = value; };
    poner("detalle-codigo", "Código " + card.code);
    poner("detalle-nombre", element.querySelector("h2").textContent);
    poner("detalle-precio", element.querySelector(".precio").textContent);
    poner("detalle-tela", element.dataset.tela?.trim() || "No especificada");
    poner("detalle-descripcion", element.dataset.descripcion?.trim() || "Sin descripción");
    poner("detalle-stock", "Consultando disponibilidad…");

    const fotos = (element.dataset.fotos || "").split(/\s+/).filter(Boolean);
    const principal = document.getElementById("detalle-foto");
    const miniaturas = document.getElementById("detalle-miniaturas");
    miniaturas.replaceChildren();
    principal.hidden = fotos.length === 0;
    if (fotos.length) {
      principal.src = "./fotos/" + fotos[0];
      principal.alt = element.querySelector("h2").textContent;
    } else {
      principal.removeAttribute("src");
    }
    for (const foto of fotos) {
      const miniatura = document.createElement("button");
      miniatura.type = "button";
      const imagen = document.createElement("img");
      imagen.src = "./fotos/" + foto;
      imagen.alt = "Ver otra fotografía";
      miniatura.append(imagen);
      miniatura.addEventListener("click", () => { principal.src = imagen.src; });
      miniaturas.append(miniatura);
    }
    detallesDialog.showModal();

    // Solo lectura: consulta la API vinculada a Entradas!T; no toca el carrito.
    const rawCode = String(card.code).trim().toUpperCase();
    const code = /^\d{3,4}$/.test(rawCode) ? "A" + rawCode.padStart(4, "0") : rawCode;
    try {
      if (!/^A\d{4}$/.test(code)) throw new Error("Código inválido");
      const response = await fetch(`/api/stock?codes=${encodeURIComponent(code)}`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error("No se pudo consultar el stock");
      const datos = await response.json();
      if (consulta !== detalleConsulta || !detallesDialog.open) return;
      const item = datos?.items?.[code];
      const unidades = Number(item?.units);
      poner("detalle-stock", item?.found === true && Number.isSafeInteger(unidades) && unidades >= 0
        ? `${unidades} unidades` : "Disponibilidad por confirmar");
    } catch {
      if (consulta === detalleConsulta && detallesDialog.open) {
        poner("detalle-stock", "Disponibilidad por confirmar");
      }
    }
  });
  card.element.querySelector(".datos").append(verDetalles);
}

// Consulta inicial al stock de Entradas!T (solo lectura).
actualizarStock(cards.map(card => card.code));
