
const ERP_WEBAPP_URL = process.env.ANTTONELA_ERP_WEBAPP_URL;
const ERP_API_KEY = process.env.ANTTONELA_ERP_API_KEY;

export function normalizarCodigoERP(value: unknown): string {
  const code = String(value ?? "").trim().toUpperCase();

  return /^\d{1,4}$/.test(code)
    ? "A" + code.padStart(4, "0")
    : code;
}

export type ItemStockERP = {
  found: boolean;
  units: number;
};

export async function consultarDetalleStockERP(
  codigos: string[]
): Promise<Record<string, ItemStockERP>> {
  if (!ERP_WEBAPP_URL || !ERP_API_KEY) {
    throw new Error("FALTAN_CREDENCIALES_ERP");
  }

  const codes = [
    ...new Set(codigos.map(normalizarCodigoERP)),
  ];

  if (codes.some(code => !/^A\d{4}$/.test(code))) {
    throw new Error("CODIGO_ERP_INVALIDO");
  }

  const items: Record<string, ItemStockERP> = {};

  for (let i = 0; i < codes.length; i += 150) {
    const grupo = codes.slice(i, i + 150);

    const response = await fetch(ERP_WEBAPP_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action: "consultar_stock",
        api_key: ERP_API_KEY,
        codes: grupo,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      throw new Error("ERP_HTTP_" + response.status);
    }

    const data = await response.json();

    if (
      data.ok !== true ||
      data.action !== "consultar_stock" ||
      data.source !== "ERP_ENTRADAS_T"
    ) {
      throw new Error("RESPUESTA_ERP_INVALIDA");
    }

    for (const code of grupo) {
      const item = data.items?.[code];

      if (
        typeof item?.found !== "boolean" ||
        !Number.isSafeInteger(item.units) ||
        item.units < 0 ||
        (!item.found && item.units !== 0)
      ) {
        throw new Error("STOCK_NO_VERIFICABLE: " + code);
      }

      items[code] = {
        found: item.found,
        units: item.units,
      };
    }
  }

  return items;
}

export async function consultarStockERP(
  codigos: string[]
): Promise<Map<string, number>> {
  const resultado = new Map<string, number>();

  try {
    const items = await consultarDetalleStockERP(codigos);

    for (const [code, item] of Object.entries(items)) {
      if (item.found) {
        resultado.set(code, item.units);
      }
    }
  } catch (error) {
    console.error("Consulta ERP fallida:", error);
  }

  return resultado;
}
