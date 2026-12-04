
import { NextResponse } from "next/server";
import {
  consultarDetalleStockERP,
} from "@/utils/erp-stock";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function responder(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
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

    const items = await consultarDetalleStockERP(codes);

    return responder({
      success: true,
      source: "ERP_ENTRADAS_T",
      items,
    });
  } catch (error) {
    console.error("Error API stock ERP:", error);

    return responder({
      success: false,
      error: "STOCK_ERP_NO_VERIFICABLE",
    }, 503);
  }
}
