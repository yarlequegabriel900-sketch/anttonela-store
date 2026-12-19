import {
    crearServicioSincronizacionVentas
} from "./sales-sync.mjs";

import {timingSafeEqual} from "node:crypto";

export function validarCredencialERP(recibida,esperada){

    if(typeof recibida !== "string" ||
       typeof esperada !== "string" ||
       !/^[a-f0-9]{96}$/.test(esperada) ||
       recibida.length !== esperada.length){
        return false;
    }

    const a=Buffer.from(recibida);
    const b=Buffer.from(esperada);

    return a.length===b.length && timingSafeEqual(a,b);
}

export function crearServicioERP(db){

    return {

        async ejecutar(datos){

            if(!datos || typeof datos!=="object"){
                throw new Error("Solicitud invalida");
            }

            switch(datos.accion){
            case "ventas_pendientes":
            case "confirmar_exportacion":
                return crearServicioSincronizacionVentas(db)
                    .ejecutar(datos);


                                case "venta_legacy": {
                    const {
                        operation_id,
                        sale_number,
                        sold_at,
                        items
                    } = datos;

                    if (
                        typeof operation_id !== "string" ||
                        !operation_id.trim() ||
                        operation_id.length > 100 ||
                        typeof sale_number !== "string" ||
                        !sale_number.trim() ||
                        sale_number.length > 100 ||
                        typeof sold_at !== "string" ||
                        !Number.isFinite(Date.parse(sold_at)) ||
                        Date.parse(sold_at) <= Date.parse(
                            "2026-12-19T22:27:29.141Z"
                        ) ||
                        !Array.isArray(items) ||
                        items.length < 1 ||
                        items.length > 500
                    ) {
                        throw new Error("Venta legacy invalida");
                    }

                    const grupos = new Map();

                    for (const item of items) {
                        if (
                            !item ||
                            typeof item.code !== "string" ||
                            !/^[A-Z0-9_-]{1,80}$/.test(item.code) ||
                            !Number.isSafeInteger(item.quantity) ||
                            item.quantity <= 0
                        ) {
                            throw new Error("Detalle invalido");
                        }

                        const cantidad =
                            (grupos.get(item.code) || 0)
                            + item.quantity;

                        if (cantidad > 2147483647) {
                            throw new Error("Cantidad invalida");
                        }

                        grupos.set(item.code,cantidad);
                    }

                    const normalizados = [...grupos]
                        .sort((a,b) => a[0].localeCompare(b[0]))
                        .map(([code,quantity]) => ({
                            code,quantity
                        }));

                    const r = await db.query(
                        `SELECT pos_v2.sync_legacy_sale(
                            $1::text,
                            $2::text,
                            $3::timestamptz,
                            $4::jsonb
                        ) AS resultado`,
                        [
                            operation_id.trim(),
                            sale_number.trim(),
                            sold_at,
                            JSON.stringify(normalizados)
                        ]
                    );

                    return r.rows[0].resultado;
                }

case "diagnostico": {
                    const r=await db.query(`
                        SELECT
                            current_user AS usuario,
                            to_regprocedure(
                                'pos_v2.sync_catalog(jsonb)'
                            ) IS NOT NULL AS catalogo,
                            to_regprocedure(
                                'pos_v2.apply_inventory_event(text,text,text,integer)'
                            ) IS NOT NULL AS inventario
                    `);

                    return {
                        ok:true,
                        conexion:true,
                        catalogo:r.rows[0].catalogo,
                        inventario:r.rows[0].inventario
                    };
                }

                case "catalogo": {

                    if(!Array.isArray(datos.productos) ||
                       datos.productos.length<1 ||
                       datos.productos.length>500){
                        throw new Error("Lote invalido");
                    }

                    for(const p of datos.productos){

                        if(!p ||
                           typeof p.code!=="string" ||
                           typeof p.name!=="string" ||
                           !p.code.trim() ||
                           !p.name.trim() ||
                           p.code.length>80 ||
                           p.name.length>300){
                            throw new Error("Producto invalido");
                        }

                        for(const campo of [
                            "normal_price",
                            "wholesale_price"
                        ]){
                            const n=p[campo];

                            if(n!==null &&
                               (typeof n!=="number" ||
                                !Number.isFinite(n) ||
                                n<0 ||
                                n>999999)){
                                throw new Error("Precio invalido");
                            }
                        }
                    }

                    const r=await db.query(`
                        SELECT pos_v2.sync_catalog(
                            $1::jsonb
                        ) AS resultado
                    `,[JSON.stringify(datos.productos)]);

                    return r.rows[0].resultado;
                }

                                case "correccion_stock": {
    const {event_id,codigo,stock,motivo} = datos;

    if (
        typeof event_id !== "string" ||
        !/^[A-Za-z0-9_-]{16,80}$/.test(event_id) ||
        typeof codigo !== "string" ||
        !codigo.trim() ||
        codigo.length > 80 ||
        !Number.isInteger(stock) ||
        stock < 0 ||
        stock > 2147483647 ||
        typeof motivo !== "string" ||
        !motivo.trim() ||
        motivo.length > 500
    ) {
        throw new Error("Correccion de inventario invalida");
    }

    const r = await db.query(
        "SELECT pos_v2.correct_inventory($1,$2,$3,$4) AS resultado",
        [
            event_id,
            codigo.trim().toUpperCase(),
            stock,
            motivo.trim()
        ]
    );

    return r.rows[0].resultado;
}

case "inventario_definitivo": {
    const resultado = await db.query(
        "SELECT pos_v2.erp_inventory_bridge() AS resultado"
    );
    return resultado.rows[0].resultado;
}

case "inventario_provisional": {

                    if(typeof datos.captured_at !== "string" ||
                       !Number.isFinite(Date.parse(datos.captured_at)) ||
                       !Array.isArray(datos.inventario) ||
                       datos.inventario.length < 1 ||
                       datos.inventario.length > 10000){
                        throw new Error("Captura invalida");
                    }

                    const codigos = new Set();

                    for(const p of datos.inventario){

                        if(!p ||
                           typeof p.code !== "string" ||
                           !/^[A-Z0-9_-]{1,80}$/.test(p.code) ||
                           !Number.isSafeInteger(p.stock) ||
                           p.stock < 0 ||
                           p.stock > 2147483647 ||
                           codigos.has(p.code)){
                            throw new Error("Inventario invalido");
                        }

                        codigos.add(p.code);
                    }

                    const r = await db.query(`
                        SELECT pos_v2.refresh_inventory_shadow(
                            $1::timestamptz,$2::jsonb
                        ) AS resultado
                    `,[
                        datos.captured_at,
                        JSON.stringify(datos.inventario)
                    ]);

                    return r.rows[0].resultado;
                }

                case "movimiento": {

                    if(typeof datos.event_id!=="string" ||
                       !/^[A-Za-z0-9_-]{16,100}$/.test(datos.event_id) ||
                       typeof datos.code!=="string" ||
                       !datos.code.trim() ||
                       datos.code.length>80 ||
                       ![
                           "TRANSFER_IN",
                           "TRANSFER_OUT",
                           "RETURN",
                           "ADJUSTMENT"
                       ].includes(datos.type) ||
                       !Number.isSafeInteger(datos.quantity) ||
                       datos.quantity===0 ||
                       Math.abs(datos.quantity)>2147483647){
                        throw new Error("Movimiento invalido");
                    }

                    const r=await db.query(`
                        SELECT pos_v2.apply_inventory_event(
                            $1,$2,$3,$4
                        ) AS resultado
                    `,[
                        datos.event_id,
                        datos.code,
                        datos.type,
                        datos.quantity
                    ]);

                    return r.rows[0].resultado;
                }

                default:
                    throw new Error("Accion no autorizada");
            }
        }
    };
}