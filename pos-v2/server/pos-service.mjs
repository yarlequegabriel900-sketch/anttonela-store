import { crearServicioVentas } from "./sale-service.mjs";

export function crearServicioPOS(db) {

    const ventas = crearServicioVentas(db);

    async function consultar(sql,args=[]) {
        const r = await db.query(sql,args);
        const resultado = r.rows[0]?.r;

        if (resultado == null) {
            throw new Error("Registro no encontrado");
        }

        return resultado;
    }

    async function ejecutar(accion,datos,usuario) {

        if (
            !usuario ||
            typeof usuario.vendedor !== "string" ||
            !usuario.vendedor.trim() ||
            !["CAJERO","ADMIN"].includes(usuario.rol)
        ) {
            throw new Error("Acceso no autorizado");
        }

        const vendedor = usuario.vendedor.trim();

        datos = datos || {};

        switch(accion) {

            case "catalogo":
                return ventas.catalogo(datos.codigo);

            case "confirmar":
                return ventas.confirmar(datos,vendedor);

            case "operacion":
            case "reimpresion": {
                const funcion = accion === "operacion"
                    ? "find_operation"
                    : "reprint_sale";

                return consultar(
                    `SELECT pos_v2.${funcion}(operation_id) AS r
                     FROM pos_v2.sales
                     WHERE operation_id=$1
                     AND (seller=$2 OR $3::boolean)`,
                    [
                        datos.idOperacion,
                        vendedor,
                        usuario.rol === "ADMIN"
                    ]
                );
            }

            case "historial":
                return consultar(
                    `SELECT pos_v2.sale_history(
                        $1::date,$2::date,$3,$4,$5
                    ) AS r`,
                    [
                        datos.desde,
                        datos.hasta,
                        usuario.rol === "ADMIN"
                            ? datos.vendedor || null
                            : vendedor,
                        datos.limite ?? 50,
                        datos.offset ?? 0
                    ]
                );

            case "espera/guardar":
                return consultar(
                    `SELECT pos_v2.save_waiting_sale(
                        $1,$2,$3,$4::jsonb,$5
                    ) AS r`,
                    [
                        datos.idOperacion,
                        vendedor,
                        datos.etiqueta ?? "",
                        JSON.stringify(datos.datos),
                        datos.version ?? 0
                    ]
                );

            case "espera/listar":
                return consultar(
                    "SELECT pos_v2.list_waiting_sales($1) AS r",
                    [vendedor]
                );

            case "espera/recuperar":
                return consultar(
                    "SELECT pos_v2.get_waiting_sale($1,$2) AS r",
                    [datos.idBorrador,vendedor]
                );

            case "espera/eliminar":
                return consultar(
                    "SELECT pos_v2.cancel_waiting_sale($1,$2,$3) AS r",
                    [
                        datos.idBorrador,
                        vendedor,
                        datos.version
                    ]
                );

            default:
                throw new Error("Operacion no disponible");
        }
    }

    return { ejecutar };
}
