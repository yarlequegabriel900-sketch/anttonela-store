import { onRequestGet as consultarStock } from "./stock.js";

const EMPAQUE = 600;
const MINIMO = 12;
const MIN_POR_CODIGO = 3;
const MAX_COMBINADO = 12;
const RECARGO = 50;
const MAX_CODIGOS = 150;
const MAX_TOKEN = 14000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const headers = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...headers, "Content-Type": "application/json; charset=utf-8" }
});
const money = cents => { const n = BigInt(cents); return "S/ " + n / 100n + "." + String(n % 100n).padStart(2, "0"); };
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[c]);
const b64 = bytes => btoa(Array.from(bytes, c => String.fromCharCode(c)).join(""))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
async function signingKey(env) {
  const secret = env.COTIZACION_SIGNING_KEY;
  if (typeof secret !== "string" || secret.length < 32) throw new Error("missing signing key");
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
function error(message, status = 400) {
  return Object.assign(new Error(message), { status });
}
function selection(raw) {
  if (!Array.isArray(raw) || !raw.length || raw.length > MAX_CODIGOS) {
    throw error("No hay una selección válida.");
  }
  const combined = raw.length > 1;
  const seen = new Set();
  let total = 0;
  const selected = raw.map(item => {
    const code = item?.code;
    const quantity = item?.quantity;
    if (typeof code !== "string" || !/^A\d{4}$/.test(code) || seen.has(code) ||
        !Number.isSafeInteger(quantity) || quantity < (combined ? MIN_POR_CODIGO : MINIMO) ||
        (combined && quantity > MAX_COMBINADO)) {
      throw error("Cantidades o códigos inválidos. Revisa las condiciones mayoristas.");
    }
    seen.add(code);
    total += quantity;
    if (!Number.isSafeInteger(total)) throw error("Cantidad fuera de rango.");
    return { code, quantity };
  });
  if (total < MINIMO) throw error("El pedido debe alcanzar al menos 12 prendas.");
  return selected;
}
function calculate(rows) {
  let units = 0, subtotal = 0, pending = 0;
  for (const row of rows) {
    units += row.quantity;
    if (row.unitPrice === null) pending++;
    else {
      subtotal += row.unitPrice * row.quantity;
      if (!Number.isSafeInteger(subtotal) || subtotal < 0) throw error("Importe fuera de rango.");
    }
  }
  if (!Number.isSafeInteger(subtotal + EMPAQUE)) throw error("Importe fuera de rango.");
  return { units, subtotal, fee: EMPAQUE, pending, total: pending ? null : subtotal + EMPAQUE };
}
async function sign(key, payload) {
  const compressed = new Blob([JSON.stringify(payload)]).stream().pipeThrough(new CompressionStream("gzip"));
  const encoded = b64(new Uint8Array(await new Response(compressed).arrayBuffer()));
  const signature = b64(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(encoded))));
  if (encoded.length + signature.length + 1 > MAX_TOKEN) throw error("Cotización demasiado extensa.");
  return encoded + "." + signature;
}
async function verify(key, token) {
  if (typeof token !== "string" || token.length > MAX_TOKEN || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token)) return null;
  try {
    const [encoded, signature] = token.split(".");
    const bytes = unb64(signature);
    // Exige también la representación base64url canónica.
    if (b64(bytes) !== signature || !await crypto.subtle.verify("HMAC", key, bytes, encoder.encode(encoded))) return null;
    const decompressed = new Blob([unb64(encoded)]).stream().pipeThrough(new DecompressionStream("gzip"));
    const data = JSON.parse(await new Response(decompressed).text());
    if (data.v !== 1 || !Array.isArray(data.rows) || !data.rows.length) return null;
    return data;
  } catch { return null; }
}
export async function onRequestPost({ request, env }) {
  try {
    const key = await signingKey(env);
    const origin = new URL(request.url).origin;
    if (request.headers.get("Origin") && request.headers.get("Origin") !== origin) {
      return json({ error: "Origen no permitido." }, 403);
    }
    let body;
    try {
      // Límite de tamaño aun si la solicitud no incluye Content-Length.
      const reader = request.body?.getReader();
      if (!reader) throw error("Solicitud vacía.");
      const chunks = [];
      let length = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > 32000) { await reader.cancel(); throw error("Solicitud demasiado extensa.", 413); }
        chunks.push(value);
      }
      const bytes = new Uint8Array(length);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
      body = JSON.parse(decoder.decode(bytes));
    } catch (err) { throw error("Solicitud inválida.", err.status || 400); }
    const chosen = selection(body?.items);
    // Solo se usan códigos y cantidades. El nombre y el precio salen del
    // catálogo publicado, no del navegador ni del texto de WhatsApp.
    const manifestResponse = await env.ASSETS.fetch(new Request(origin + "/cotizacion-precios.json"));
    if (!manifestResponse.ok) throw new Error("manifest unavailable");
    const manifest = await manifestResponse.json();
    const rows = chosen.map(item => {
      const product = manifest[item.code];
      if (!product || product.ambiguous || typeof product.name !== "string" ||
          (product.price !== null && (!Number.isSafeInteger(product.price) || product.price <= 0))) {
        throw error(item.code + ": precio o código pendiente de revisión por Anttonela.", 409);
      }
      const unitPrice = product.price === null ? null : product.price + (item.quantity < MINIMO ? RECARGO : 0);
      if (unitPrice !== null && !Number.isSafeInteger(unitPrice)) throw error("Importe fuera de rango.");
      return { ...item, name: product.name, basePrice: product.price, unitPrice };
    });
    const totals = calculate(rows);
    const stockURL = new URL("/api/stock", origin);
    stockURL.searchParams.set("codes", chosen.map(item => item.code).join(","));
    const stockResponse = await consultarStock({ request: new Request(stockURL), env });
    if (!stockResponse.ok) throw error("No se pudo verificar Entradas T. Intenta nuevamente.", 503);
    const stock = await stockResponse.json();
    for (const row of rows) {
      const item = stock.items?.[row.code];
      if (item?.found !== true || !Number.isSafeInteger(item.units) || item.units < row.quantity) {
        throw error(row.code + ": stock insuficiente o sin confirmar. Actualiza tu cotización.", 409);
      }
    }
    const payload = { v: 1, id: crypto.randomUUID(), issued: new Date().toISOString(), rows, ...totals };
    const token = await sign(key, payload);
    const verification = new URL("/api/cotizacion", origin);
    verification.searchParams.set("token", token);
    return json({ ...payload, verification: verification.href });
  } catch (err) {
    return json({ error: err.status ? err.message : "Cotización no disponible. Intenta nuevamente." }, err.status || 503);
  }
}

function receiptHTML(data, status) {
  const valid = status === 200;
  const date = valid ? new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium", timeStyle: "short", timeZone: "America/Lima"
  }).format(new Date(data.issued)) : "";
  const code = valid ? escapeHTML(data.id) : "";
  const gallery = valid ? "/#pedido=" + encodeURIComponent(data.rows.map(row => row.code).join(",")) : "/";
  const rows = valid ? data.rows.map(row => `<tr><td><strong>${escapeHTML(row.code)}</strong><br>${escapeHTML(row.name)}</td><td>${row.quantity}</td><td>${row.unitPrice === null ? "Por confirmar" : money(row.unitPrice)}</td><td>${row.unitPrice === null ? "Por confirmar" : money(row.unitPrice * row.quantity)}</td></tr>`).join("") : "";
  const html = `<!doctype html><html lang="es-PE"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Cotización | Prendas Anttonela</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f8f3eb;color:#251c17;font:16px/1.5 system-ui,sans-serif}header{background:#251c17;color:#f7deb2;padding:20px;text-align:center;font-family:Georgia,serif;letter-spacing:.06em}main{max-width:850px;margin:auto;padding:24px 16px}section{background:#fffdfa;border:1px solid #e3d8ca;border-radius:12px;padding:20px}h1{font:500 clamp(1.6rem,5vw,2.4rem)/1.1 Georgia,serif;margin:0 0 16px}p{margin:8px 0}.valid{color:#20543d;font-weight:700}.invalid{color:#963323;font-weight:700}.ref{overflow-wrap:anywhere;font-size:.85rem;color:#584b41}.wrap{overflow-x:auto}table{border-collapse:collapse;width:100%;margin:16px 0;font-size:.95rem}td,th{padding:10px 8px;border-bottom:1px solid #e3d8ca;text-align:left}td:not(:first-child),th:not(:first-child){text-align:right;white-space:nowrap}dl{margin:16px 0;display:grid;grid-template-columns:1fr auto;gap:6px 16px}dd{margin:0;text-align:right;font-weight:650}.total{font-weight:750;color:#20543d}a{color:#20543d;font-weight:650}small{display:block;color:#584b41}@media(max-width:480px){section{padding:12px}td,th{padding:6px 4px;font-size:.83rem}}
</style><header>PRENDAS ANTTONELA</header><main><section>${valid ? `
<h1>Cotización verificada</h1><p class="valid">Firma válida · Importes originales</p><p class="ref">Referencia: ${code}<br>Emitida: ${escapeHTML(date)} (Perú)</p>
<div class="wrap"><table><thead><tr><th>Prenda</th><th>Und.</th><th>Precio c/u</th><th>Importe</th></tr></thead><tbody>${rows}</tbody></table></div>
<dl><dt>Total prendas</dt><dd>${data.units}</dd><dt>Subtotal${data.pending ? " conocido" : ""}</dt><dd>${money(data.subtotal)}</dd><dt>Embalaje y traslado</dt><dd>${money(data.fee)}</dd><dt class="total">Total estimado</dt><dd class="total">${data.pending ? "Pendiente de confirmar" : money(data.total)}</dd></dl>
<p>Mayorista desde 12 unidades del mismo código. De 3 a 11, recargo de S/ 0.50 por prenda. Tallas y colores surtidos.</p><small>Importes emitidos en la fecha indicada. La cotización no reserva prendas ni garantiza disponibilidad posterior. El asesor debe usar esta ficha, no valores editados en WhatsApp.</small><p><a href="${gallery}">Ver fotos del pedido</a></p>` : `
<h1>Cotización no verificada</h1><p class="invalid">${status === 503 ? "Servicio temporalmente no disponible." : "El enlace es inválido o fue modificado."}</p><p>No uses importes de un mensaje sin una cotización verificable. Solicita una nueva desde el catálogo.</p><a href="/">Volver al catálogo</a>`}</section></main></html>`;
  return new Response(html, {
    status, headers: { ...headers, "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" }
  });
}
export async function onRequestGet({ request, env }) {
  try {
    const key = await signingKey(env);
    const data = await verify(key, new URL(request.url).searchParams.get("token"));
    return receiptHTML(data, data ? 200 : 400);
  } catch { return receiptHTML(null, 503); }
}