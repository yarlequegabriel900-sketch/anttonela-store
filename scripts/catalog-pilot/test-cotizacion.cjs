const { test } = require("node:test");
const assert = require("node:assert/strict");
const { generateKeyPairSync } = require("node:crypto");
const { gunzipSync, gzipSync } = require("node:zlib");

test("Cotización Anttonela: importes, Entradas T y firma", async t => {
  const { onRequestPost, onRequestGet } = await import("../../functions/api/cotizacion.js");
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" }
  });
  const origin = "https://catalogo-anttonela.pages.dev";
  const prices = {
    A0899: { name: "PALAZO", price: 650 },
    A0699: { name: "POLO ZARA", price: 600 },
    A0835: { name: "SHORT TRENZA DE DAMA", price: 550 },
    A0640: { name: "POLO D E VARON", price: 1000 },
    A0088: { name: "<img src=x onerror=alert(1)>", price: null },
    A0090: { ambiguous: true },
  };
  let stock = Object.keys(prices).map(code => [code, ...Array(11).fill(""), 100]);
  const env = {
    COTIZACION_SIGNING_KEY: "a-fixed-test-only-secret-not-for-production",
    GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({ private_key: privateKey, client_email: "test@example.invalid" }),
    GOOGLE_SHEETS_ID: "fake-sheet",
    GOOGLE_SHEETS_TAB: "Entradas",
    ASSETS: { fetch: async req => {
      assert.equal(new URL(req.url).pathname, "/cotizacion-precios.json");
      return Response.json(prices);
    } }
  };
  const oldFetch = global.fetch;
  global.fetch = async url => {
    const urlText = String(url);
    if (urlText === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "test" });
    if (urlText.startsWith("https://sheets.googleapis.com/v4/spreadsheets/")) {
      assert.ok(decodeURIComponent(urlText).includes("'Entradas'!H3:T"));
      return Response.json({ values: stock });
    }
    throw Error("Red inesperada de prueba");
  };
  t.after(() => { global.fetch = oldFetch; });
  const make = (items, bindings = env) => onRequestPost({
    request: new Request(origin + "/api/cotizacion", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items, total: 1, fee: 0, subtotal: 1 })
    }), env: bindings
  });
  const selected = [
    { code: "A0899", quantity: 3, price: 1 },
    { code: "A0699", quantity: 3, price: 1 },
    { code: "A0835", quantity: 3, price: 1 },
    { code: "A0640", quantity: 4, price: 1 },
  ];
  await t.test("Ejemplo real: 13 prendas, 100.50 + 6.00 = 106.50", async () => {
    const response = await make(selected);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.units, 13);
    assert.equal(data.subtotal, 10050);
    assert.equal(data.fee, 600);
    assert.equal(data.total, 10650);
    assert.deepEqual(data.rows.map(r => r.unitPrice * r.quantity), [2100, 1950, 1800, 4200]);
    const receipt = await onRequestGet({ request: new Request(data.verification), env });
    assert.equal(receipt.status, 200);
    const html = await receipt.text();
    assert.match(html, /Firma válida/);
    assert.match(html, /106\.50/);
    assert.match(html, /Embalaje y traslado/);
    // Cambiar el total y volver a comprimir conservando la firma original no debe funcionar.
    const url = new URL(data.verification);
    const [payload, signature] = url.searchParams.get("token").split(".");
    const changed = JSON.parse(gunzipSync(Buffer.from(payload, "base64url")));
    changed.total = 100;
    changed.rows[0].unitPrice = 1;
    url.searchParams.set("token", gzipSync(JSON.stringify(changed)).toString("base64url") + "." + signature);
    const forged = await onRequestGet({ request: new Request(url), env });
    assert.equal(forged.status, 400);
    assert.match(await forged.text(), /no verificada/);
  });
  await t.test("Un código: 12 al precio base, 6 solo una vez", async () => {
    const response = await make([{ code: "A0899", quantity: 12 }]);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.subtotal, 7800);
    assert.equal(data.total, 8400);
  });
  await t.test("3 + 6 + 3 válido; menos de 12, código repetido o más de 12 combinado inválido", async () => {
    assert.equal((await make([{code:"A0899",quantity:3},{code:"A0699",quantity:6},{code:"A0835",quantity:3}])).status,200);
    assert.equal((await make([{ code:"A0899", quantity:11 }])).status,400);
    assert.equal((await make([{ code:"A0899", quantity:9 },{ code:"A0699", quantity:2 }])).status,400);
    assert.equal((await make([{ code:"A0899", quantity:13 },{ code:"A0699", quantity:3 }])).status,400);
    assert.equal((await make([{ code:"A0899", quantity:6 },{ code:"A0899", quantity:6 }])).status,400);
    assert.equal((await make([{ code:"A0090", quantity:12 }])).status,409);
  });
  await t.test("Sin precio: subtotal conocido, cargo separado, total pendiente, HTML escapado", async () => {
    const response = await make([{code:"A0088",quantity:12}]);
    assert.equal(response.status,200);
    const data = await response.json();
    assert.equal(data.total,null);
    assert.equal(data.fee,600);
    const receipt = await onRequestGet({ request: new Request(data.verification), env });
    assert.equal(receipt.status,200);
    const html = await receipt.text();
    assert.match(html,/Pendiente de confirmar/);
    assert.ok(!html.includes("<img src=x"));
  });
  await t.test("Entradas T: agotado, stock insuficiente, duplicado, vacío y ausencia no permiten firmar", async () => {
    const original = stock;
    for (const amount of [0, 11, "", null]) {
      stock = [["A0899", ...Array(11).fill(""), amount]];
      assert.equal((await make([{code:"A0899",quantity:12}])).status,409);
    }
    stock = [["A0899", ...Array(11).fill(""), 100], ["A0899", ...Array(11).fill(""), 100]];
    assert.equal((await make([{code:"A0899",quantity:12}])).status,409);
    stock = [];
    assert.equal((await make([{code:"A0899",quantity:12}])).status,409);
    stock = original;
  });
  await t.test("Sin secreto no se emite cotización sin firma", async () => {
    const response = await make(selected, {...env, COTIZACION_SIGNING_KEY: ""});
    assert.equal(response.status,503);
    assert.equal((await response.json()).verification,undefined);
  });
  await t.test("La verificación se conserva con cambio posterior de precios", async () => {
    const response = await make([{code:"A0899",quantity:12}]);
    const data = await response.json();
    prices.A0899.price = 750;
    const receipt = await onRequestGet({request:new Request(data.verification),env});
    assert.match(await receipt.text(),/84\.00/);
    prices.A0899.price = 650;
  });
});