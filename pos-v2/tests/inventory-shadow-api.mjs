import {PGlite} from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
import {crearServicioERP} from "../server/erp-sync.mjs";

const db = new PGlite();

try{

    for(const f of fs.readdirSync("pos-v2/sql")
        .filter(f=>f.endsWith(".sql")).sort()){

        await db.exec(
            fs.readFileSync("pos-v2/sql/"+f,"utf8")
                .replace(/^\uFEFF/,"")
        );
    }

    const servicio = crearServicioERP(db);

    const captura = {
        accion:"inventario_provisional",
        captured_at:new Date().toISOString(),
        inventario:[
            {code:"TEST001",stock:100},
            {code:"TEST002",stock:50}
        ]
    };

    const r = await servicio.ejecutar(captura);

    assert.equal(r.ok,true);
    assert.equal(r.aplicado,true);
    assert.equal(Number(r.unidades),150);

    console.log("OK: Captura recibida");

    const antigua = await servicio.ejecutar({
        ...captura,
        captured_at:new Date(
            Date.parse(captura.captured_at)-1000
        ).toISOString()
    });

    assert.equal(antigua.aplicado,false);

    console.log("OK: Capturas antiguas bloqueadas");

    await assert.rejects(()=>servicio.ejecutar({
        ...captura,
        inventario:[{code:"TEST001",stock:-1}]
    }));

    await assert.rejects(()=>servicio.ejecutar({
        ...captura,
        inventario:[
            {code:"TEST001",stock:10},
            {code:"TEST001",stock:20}
        ]
    }));

    console.log("OK: Datos invalidos rechazados");

    const estado = await db.query(`
        SELECT
            (SELECT count(*) FROM pos_v2.sales)::int AS ventas,
            (SELECT count(*) FROM pos_v2.inventory)::int AS inventario,
            (SELECT count(*) FROM pos_v2.inventory_initialization)::int AS inicializado
    `);

    assert.equal(estado.rows[0].ventas,0);
    assert.equal(estado.rows[0].inventario,0);
    assert.equal(estado.rows[0].inicializado,0);

    console.log("OK: Inventario definitivo intacto");
    console.log("TODAS LAS PRUEBAS APROBADAS");

}finally{
    await db.close();
}