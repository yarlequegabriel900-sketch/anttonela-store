
/**
 * PRENDAS ANTTONELA
 * Cloudflare Pages Function: /api/stock
 * Solo lectura: Entradas!H y Entradas!T
 */

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });

function spreadsheetId(value) {
  const text = String(value || "").trim();
  const match = text.match(/\/spreadsheets\/d\/([^/?#]+)/);
  return match ? match[1] : text;
}

function base64url(value) {
  const bytes = value instanceof Uint8Array
    ? value
    : new TextEncoder().encode(value);

  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function googleToken(serviceAccount) {
  const pem = serviceAccount.private_key
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");

  const bytes = Uint8Array.from(
    atob(pem),
    character => character.charCodeAt(0)
  );

  const key = await crypto.subtle.importKey(
    "pkcs8",
    bytes,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const now = Math.floor(Date.now() / 1000);

  const header = base64url(JSON.stringify({
    alg: "RS256",
    typ: "JWT"
  }));

  const payload = base64url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets.readonly",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  }));

  const unsigned = header + "." + payload;

  const signature = new Uint8Array(
    await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      key,
      new TextEncoder().encode(unsigned)
    )
  );

  const assertion = unsigned + "." + base64url(signature);

  const response = await fetch(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion
      })
    }
  );

  if (!response.ok) {
    throw new Error("Autenticacion de Google fallida");
  }

  const result = await response.json();
  if (!result.access_token) {
    throw new Error("Google no devolvio un token");
  }

  return result.access_token;
}

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);

    const codes = [
      ...new Set(
        (url.searchParams.get("codes") || "")
          .split(",")
          .map(code => code.trim().toUpperCase())
          .filter(Boolean)
      )
    ];

    if (
      !codes.length ||
      codes.length > 150 ||
      codes.some(code => !/^A\d{4}$/.test(code))
    ) {
      return json({ error: "Codigos invalidos" }, 400);
    }

    if (
      !env.GOOGLE_SERVICE_ACCOUNT_JSON ||
      !env.GOOGLE_SHEETS_ID ||
      !env.GOOGLE_SHEETS_TAB
    ) {
      return json({ error: "Configuracion incompleta" }, 503);
    }

    const account = JSON.parse(
      env.GOOGLE_SERVICE_ACCOUNT_JSON
    );

    const accessToken = await googleToken(account);

    const id = spreadsheetId(env.GOOGLE_SHEETS_ID);
    const tab = String(env.GOOGLE_SHEETS_TAB).trim();
    const range = "'" + tab.replace(/'/g, "''") + "'!H3:T";

    const endpoint =
      "https://sheets.googleapis.com/v4/spreadsheets/" +
      encodeURIComponent(id) +
      "/values/" +
      encodeURIComponent(range) +
      "?valueRenderOption=UNFORMATTED_VALUE";

    const response = await fetch(endpoint, {
      headers: {
        Authorization: "Bearer " + accessToken
      }
    });

    if (!response.ok) {
      throw new Error("No se pudo leer Google Sheets");
    }

    const data = await response.json();
    const requested = new Set(codes);
    const items = Object.fromEntries(
      codes.map(code => [
        code,
        { found: false, units: 0 }
      ])
    );

    const vistos = new Set();

    for (const row of data.values || []) {
      const code = String(row[0] || "")
        .trim()
        .toUpperCase();

      if (!requested.has(code)) continue;

      const entry = items[code];

      // Cada codigo debe tener una sola fila en Entradas.
      if (vistos.has(code)) {
        entry.found = false;
        entry.units = 0;
        continue;
      }

      vistos.add(code);

      const raw = row[12];

      const number = typeof raw === "number"
        ? raw
        : Number(String(raw ?? "").trim().replace(",", "."));

      // Sin stock verificable si T esta vacia o es invalida.
      if (
        raw === "" ||
        raw == null ||
        !Number.isSafeInteger(number) ||
        number < 0
      ) {
        entry.found = false;
        entry.units = 0;
        continue;
      }

      entry.found = true;
      entry.units = number;
    }

    // Un codigo duplicado no debe recuperar disponibilidad.
    for (const code of requested) {
      const matches = (data.values || []).filter(row =>
        String(row[0] || "").trim().toUpperCase() === code
      );

      if (matches.length > 1) {
        items[code] = { found: false, units: 0 };
      }
    }
    return json({ items });

  } catch (error) {
    console.error("Error interno consultando stock", error.message);

    return json({
      error: "No se pudo verificar la disponibilidad"
    }, 503);
  }
}
