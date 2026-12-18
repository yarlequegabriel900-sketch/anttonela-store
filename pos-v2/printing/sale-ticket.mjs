import { prepararTextoTicketEpsonTiendaV1 } from "./ticket-epson.mjs";

export async function generarTicketVenta(db, saleId) {
    const venta = await db.query(
        "SELECT * FROM pos_v2.sales WHERE id = $1",
        [saleId]
    );

    if (venta.rows.length !== 1) {
        throw new Error("Venta no encontrada");
    }

    const v = venta.rows[0];

    const detalle = await db.query(
        "SELECT * FROM pos_v2.sale_items WHERE sale_id = $1 ORDER BY id",
        [saleId]
    );

    const pagos = await db.query(
        "SELECT method, SUM(amount) AS amount FROM pos_v2.payments WHERE sale_id = $1 GROUP BY method",
        [saleId]
    );

    const medios = {
        efectivo: 0,
        yape: 0,
        plin: 0,
        otros: 0
    };

    for (const p of pagos.rows) {
        medios[p.method.toLowerCase()] = Number(p.amount);
    }

    return prepararTextoTicketEpsonTiendaV1({
        ok: true,
        duplicada: false,
        numero: v.sale_number,
        fecha: new Date(v.created_at).toLocaleString("es-PE", {
            timeZone: "America/Lima"
        }),
        vendedor: v.seller,
        nombreCliente: v.customer_name || "",
        dniCliente: v.customer_document || "",
        total: Number(v.total),
        recibido: Object.values(medios).reduce((a,b) => a+b, 0),
        vuelto: Number(v.change_amount),
        pagos: medios,
        productos: detalle.rows.map(p => ({
            codigo: p.code,
            descripcion: p.description,
            cantidad: p.quantity,
            precioOriginal: p.normal_price,
            precioAplicado: Number(p.applied_price),
            subtotal: Number(p.subtotal)
        }))
    });
}
