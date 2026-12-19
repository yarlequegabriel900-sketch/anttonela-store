export function crearServicioVentas(db) {

    async function confirmar(datos, vendedorAutenticado) {

        if (!vendedorAutenticado) {
            throw new Error("Vendedor no autenticado");
        }

        if (!Array.isArray(datos.productos)) {
            throw new Error("Productos invalidos");
        }

        const items = datos.productos.map(p => ({
            code: String(p.codigo ?? "").trim(),
            quantity: Number(p.cantidad),
            price: Number(p.precioAplicado ?? p.precio)
        }));

        const pagos = datos.pagos || {};

        const payments = [
            ["EFECTIVO", pagos.efectivo ?? 0],
            ["YAPE", pagos.yape ?? 0],
            ["PLIN", pagos.plin ?? 0],
            ["OTROS", pagos.otros ?? 0]
        ].map(([method,amount]) => ({
            method,
            amount: Number(amount)
        }));

        if (payments.some(p =>
            !Number.isFinite(p.amount) || p.amount < 0
        )) {
            throw new Error("Importe de pago invalido");
        }

        const resultado = await db.query(
            `SELECT pos_v2.confirm_and_print(
                $1,$2,$3::jsonb,$4::jsonb,$5,$6,$7
            ) AS venta`,
            [
                datos.idOperacion,
                vendedorAutenticado,
                JSON.stringify(items),
                JSON.stringify(
                    payments.filter(p => p.amount > 0)
                ),
                datos.nombreCliente ?? "",
                datos.dniCliente ?? "",
                datos.ceCliente ?? ""
            ]
        );

        return resultado.rows[0].venta;
    }

    async function catalogo(codigo) {
        const r = await db.query(
            "SELECT pos_v2.catalog_price($1) AS producto",
            [String(codigo).trim()]
        );

        if (!r.rows[0].producto) {
            throw new Error("Producto no encontrado");
        }

        return {
            ok: true,
            ...r.rows[0].producto
        };
    }

    return { confirmar, catalogo };
}
