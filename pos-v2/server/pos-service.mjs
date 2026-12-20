import { crearServicioVentas } from "./sale-service.mjs";
import {consultarReporteA4} from "./reporte-a4.mjs";
import {ejecutarCajaCentral} from "./central-servidor.mjs";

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

            case "catalogo/listar": {
                const r = await db.query(`
                    SELECT
                        p.code AS codigo,
                        p.name AS descripcion,
                        p.normal_price AS "precioNormal",
                        p.wholesale_price AS "precioMayorista",
                        CASE
                            WHEN EXISTS (
                                SELECT 1
                                FROM pos_v2.settings
                                WHERE key='christmas_event'
                                AND value='true'::jsonb
                            )
                            THEN NULLIF(p.wholesale_price,0)
                            ELSE p.normal_price
                        END AS "precioSugerido",
                        i.stock
                    FROM pos_v2.products p
                    JOIN pos_v2.inventory i USING(code)
                    WHERE p.active=true
                    ORDER BY p.code
                    LIMIT 10001
                `);

                if(r.rows.length>10000){
                    throw new Error("Catalogo excede limite");
                }

                const productos=r.rows.map(p=>({
                    ...p,
                    precioNormal:p.precioNormal==null
                        ? null : Number(p.precioNormal),
                    precioMayorista:p.precioMayorista==null
                        ? null : Number(p.precioMayorista),
                    precioSugerido:p.precioSugerido==null
                        ? null : Number(p.precioSugerido),
                    stock:Number(p.stock)
                }));

                return {
                    ok:true,
                    productos,
                    cantidad:productos.length
                };
            }

            case "catalogo":
                return ventas.catalogo(datos.codigo);

            case "confirmar":
                return ventas.confirmar(datos,vendedor);

            case "operacion": {
                const r = await db.query(
                    "SELECT pos_v2.find_operation(operation_id) AS r FROM pos_v2.sales WHERE operation_id=$1 AND (seller=$2 OR $3::boolean)",
                    [datos.idOperacion,vendedor,usuario.rol === "ADMIN"]
                );
                return r.rows[0]?.r ?? {
                    ok:false,codigo:"OPERACION_NO_ENCONTRADA",
                    mensaje:"Operacion no encontrada para esta caja"
                };
            }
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

            case "mis-tickets/listar": {

                if (usuario.rol !== "CAJERO") {
                    throw new Error("Acceso exclusivo de caja");
                }

                const fecha = datos.fecha;
                const offset = datos.offset ?? 0;

                if (
                    typeof fecha !== "string" ||
                    !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
                    !Number.isFinite(Date.parse(fecha)) ||
                    !Number.isSafeInteger(offset) ||
                    offset < 0 || offset > 100000
                ) {
                    throw new Error("Consulta invalida");
                }

                const r = await consultar(
                    `SELECT pos_v2.sale_history(
                        $1::date,$1::date,$2,50,$3
                    ) AS r`,
                    [fecha,vendedor,offset]
                );

                return {
                    ok:true,
                    cantidad:Number(r.cantidad),
                    ventas:r.ventas.map(v=>({
                        idOperacion:v.idOperacion,
                        numero:v.numero,
                        fecha:v.fecha,
                        nombreCliente:v.nombreCliente,
                        total:v.total
                    }))
                };
            }

            case "mis-tickets/reimprimir": {

                if (usuario.rol !== "CAJERO") {
                    throw new Error("Acceso exclusivo de caja");
                }

                if (
                    typeof datos.idOperacion !== "string" ||
                    !datos.idOperacion.trim() ||
                    datos.idOperacion.length > 128
                ) {
                    throw new Error("Operacion invalida");
                }

                return consultar(
                    `SELECT pos_v2.reprint_sale(operation_id) AS r
                     FROM pos_v2.sales
                     WHERE operation_id=$1
                     AND seller=$2`,
                    [datos.idOperacion,vendedor]
                );
            }

            case "historial":
                if(datos.cajaCentral === true) return ejecutarCajaCentral(db,datos,usuario);
                if(datos.reporteA4 === true) return consultarReporteA4(db,datos,usuario);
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
