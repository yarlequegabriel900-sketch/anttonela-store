import {PGlite} from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";

const db = new PGlite();

try {
    for(const f of fs.readdirSync("pos-v2/sql")
        .filter(f=>f.endsWith(".sql")).sort()){

        await db.exec(
            fs.readFileSync("pos-v2/sql/"+f,"utf8")
                .replace(/^\uFEFF/,"")
        );
    }

    await db.exec(`
        INSERT INTO pos_v2.products
        (code,name,normal_price)
        VALUES ('TEST327','PRODUCTO PRUEBA',15);

        INSERT INTO pos_v2.inventory(code,stock)
        VALUES ('TEST327',0);

        SELECT pos_v2.initialize_inventory(
            'SNAPSHOT_LOCAL_327',
            '[{"code":"TEST327","stock":2}]'::jsonb
        );
    `);

    await db.query(
        "SELECT pos_v2.confirm_and_print($1,$2,$3::jsonb,$4::jsonb)",
        [
            "OPERACION_LOCAL_327",
            "CAJA-1",
            JSON.stringify([
                {code:"TEST327",quantity:3,price:10}
            ]),
            JSON.stringify([
                {method:"EFECTIVO",amount:30}
            ])
        ]
    );

    const consultar = async () =>
        (await db.query(
            "SELECT pos_v2.pending_sales_export(50) AS r"
        )).rows[0].r;

    const primera = await consultar();
    const segunda = await consultar();

    assert.equal(primera.length,1);
    assert.equal(primera[0].venta.total,30);
    assert.equal(primera[0].faltantes[0].cantidad,1);
    assert.deepEqual(primera,segunda);

    console.log("OK: Exportacion de venta completa");
    console.log("OK: Faltantes conservados");
    console.log("OK: Reintentos sin modificar ventas");

    const stock = await db.query(
        "SELECT stock FROM pos_v2.inventory WHERE code='TEST327'"
    );

    assert.equal(stock.rows[0].stock,0);

    console.log("OK: Exportacion no descuenta stock");
    console.log("TODAS LAS PRUEBAS APROBADAS");

} finally {
    await db.close();
}
