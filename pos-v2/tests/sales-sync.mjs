import {PGlite} from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";

import {
    crearServicioSincronizacionVentas
} from "../server/sales-sync.mjs";

const db = new PGlite();

try {

    for(const f of fs.readdirSync("pos-v2/sql")
        .filter(f=>f.endsWith(".sql")).sort()) {

        await db.exec(
            fs.readFileSync("pos-v2/sql/"+f,"utf8")
                .replace(/^\uFEFF/,"")
        );
    }

    await db.exec(`
        INSERT INTO pos_v2.products
        (code,name,normal_price)
        VALUES ('TEST331','PRENDA PRUEBA',15);

        INSERT INTO pos_v2.inventory(code,stock)
        VALUES ('TEST331',0);

        SELECT pos_v2.initialize_inventory(
            'SNAPSHOT_LOCAL_331',
            '[{"code":"TEST331","stock":10}]'::jsonb
        );
    `);

    const servicio = crearServicioSincronizacionVentas(db);

    const listar = () => servicio.ejecutar({
        accion:"ventas_pendientes",
        limite:50
    });

    assert.equal((await listar()).ventas.length,0);

    for(let i=0;i<3;i++) {

        await db.query(
            "SELECT pos_v2.confirm_and_print($1,$2,$3::jsonb,$4::jsonb)",
            [
                "OPERACION_LOCAL_331_"+i,
                "CAJA-"+(i+1),
                JSON.stringify([
                    {code:"TEST331",quantity:2,price:10}
                ]),
                JSON.stringify([
                    {method:"EFECTIVO",amount:20}
                ])
            ]
        );
    }

    const primera = await listar();
    const segunda = await listar();

    assert.equal(primera.ventas.length,3);
    assert.deepEqual(primera,segunda);

    console.log("OK: Ventas de tres cajas exportadas");

    await assert.rejects(()=>servicio.ejecutar({
        accion:"confirmar_exportacion",
        queue_id:primera.ventas[0].queue_id,
        sale_id:"00000000-0000-0000-0000-000000000000"
    }));

    assert.equal((await listar()).ventas.length,3);

    console.log("OK: Confirmacion incorrecta rechazada");

    for(const venta of primera.ventas) {

        const datos = {
            accion:"confirmar_exportacion",
            queue_id:venta.queue_id,
            sale_id:venta.sale_id
        };

        assert.equal(
            (await servicio.ejecutar(datos)).duplicado,
            false
        );

        assert.equal(
            (await servicio.ejecutar(datos)).duplicado,
            true
        );
    }

    assert.equal((await listar()).ventas.length,0);

    console.log("OK: Exportaciones confirmadas sin duplicados");

    const r = await db.query(`
        SELECT stock
        FROM pos_v2.inventory
        WHERE code='TEST331'
    `);

    assert.equal(r.rows[0].stock,4);

    console.log("OK: Inventario descontado una sola vez");

    await assert.rejects(()=>servicio.ejecutar({
        accion:"ventas_pendientes",
        limite:500
    }));

    await assert.rejects(()=>servicio.ejecutar({
        accion:"eliminar_ventas"
    }));

    console.log("OK: Solicitudes invalidas bloqueadas");
    console.log("TODAS LAS PRUEBAS APROBADAS");

} finally {
    await db.close();
}