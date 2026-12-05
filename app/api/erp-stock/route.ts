
import { NextResponse } from "next/server";
import { consultarDetalleStockERP } from "@/utils/erp-stock";
import { createClient } from "@supabase/supabase-js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function responder(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);

    const codes = [
      ...new Set(
        (url.searchParams.get("codes") || "")
          .split(",")
          .map(code => code.trim().toUpperCase())
          .filter(Boolean)
      ),
    ];

    if (
      codes.length === 0 ||
      codes.length > 150 ||
      codes.some(code => !/^A\d{4}$/.test(code))
    ) {
      return responder({ error: "CODIGOS_INVALIDOS" }, 400);
    }

    // La columna Entradas!T ya considera las reservas
    // aplicadas en el ERP.
    const erpItems = await consultarDetalleStockERP(codes);

    // Consultar solamente las reservas web pendientes
    // de descontarse en el ERP.
    const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);

    const { data, error } = await supabase.rpc(
      "anttonela_reservas_web_pendientes_erp",
      { p_codes: codes }
    );

    if (error || !Array.isArray(data)) {
      console.error("Error consultando reservas pendientes:", error);
      return responder({
        success: false,
        error: "RESERVAS_NO_VERIFICABLES",
      }, 503);
    }

    const pendientes = new Map<string, number>();

    for (const fila of data) {
      const codigo = String(fila.codigo || "");
      const cantidad = Number(fila.unidades_pendientes);

      if (
        !codes.includes(codigo) ||
        !Number.isSafeInteger(cantidad) ||
        cantidad < 0 ||
        pendientes.has(codigo)
      ) {
        throw new Error("RESERVAS_INVALIDAS");
      }

      pendientes.set(codigo, cantidad);
    }

    const items: Record<
      string,
      { found: boolean; units: number }
    > = {};

    for (const code of codes) {
      const stock = erpItems[code];

      if (!stock) {
        throw new Error("STOCK_ERP_INCOMPLETO");
      }

      const pendiente = pendientes.get(code) ?? 0;

      // No restar reservas ya aplicadas al ERP.
      const disponible = Math.max(
        0,
        stock.units - pendiente
      );

      items[code] = {
        found: stock.found,
        units: stock.found ? disponible : 0,
      };
    }

    return responder({
      success: true,
      source: "ERP_T_AJUSTADO_RESERVAS_PENDIENTES",
      items,
    });

  } catch (error) {
    console.error("Error API stock ERP:", error);

    return responder({
      success: false,
      error: "STOCK_NO_VERIFICABLE",
    }, 503);
  }
}
