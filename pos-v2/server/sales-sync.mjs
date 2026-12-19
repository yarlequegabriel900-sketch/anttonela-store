export function crearServicioSincronizacionVentas(db) {

    return {

        async ejecutar(datos) {

            if (!datos || typeof datos !== "object") {
                throw new Error("Solicitud invalida");
            }

            switch (datos.accion) {

                case "ventas_pendientes": {

                    const limite = datos.limite ?? 50;

                    if (
                        !Number.isInteger(limite) ||
                        limite < 1 ||
                        limite > 100
                    ) {
                        throw new Error("Limite invalido");
                    }

                    const r = await db.query(
                        "SELECT pos_v2.pending_sales_export($1) AS resultado",
                        [limite]
                    );

                    return {
                        ok:true,
                        ventas:r.rows[0].resultado
                    };
                }

                case "confirmar_exportacion": {

                    const id = String(datos.queue_id ?? "");
                    const venta = String(datos.sale_id ?? "");

                    if (
                        !/^[1-9][0-9]{0,18}$/.test(id) ||
                        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(venta)
                    ) {
                        throw new Error("Identificadores invalidos");
                    }

                    const r = await db.query(
                        "SELECT pos_v2.ack_sales_export($1::bigint,$2::uuid) AS resultado",
                        [id,venta]
                    );

                    return r.rows[0].resultado;
                }

                default:
                    throw new Error("Accion no autorizada");
            }
        }
    };
}