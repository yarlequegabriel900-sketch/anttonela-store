import {PGlite} from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";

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
        VALUES ('TEST330','PRODUCTO PRUEBA',15);

        INSERT INTO pos_v2.inventory(code,stock)
        VALUES ('TEST330',0);

        SELECT pos_v2.initialize_inventory(
            'SNAPSHOT_LOCAL_330',
            '[{"code":"TEST330","stock":2}]'::jsonb
        );
    `);

    await db.query(
        "SELECT pos_v2.confirm_and_print($1,$2,$3::jsonb,$4::jsonb)",
        [
            "OPERACION_LOCAL_330",
            "CAJA-1",
            JSON.stringify([
                {code:"TEST330",quantity:3,price:10}
            ]),
            JSON.stringify([
                {method:"EFECTIVO",amount:30}
            ])
        ]
    );

    const exportar = async () =>
        (await db.query(
            "SELECT pos_v2.pending_sales_export(50) AS r"
        )).rows[0].r;

    const ventas = await exportar();

    assert.equal(ventas.length,1);

    const v = ventas[0];

    assert.equal(v.idOperacion,"OPERACION_LOCAL_330");
    assert.equal(v.venta.total,30);
    assert.equal(v.faltantes[0].cantidad,1);

    console.log("OK: Identificador y faltantes exportados");

    const confirmar = async () =>
        (await db.query(
            "SELECT pos_v2.ack_sales_export($1,$2::uuid) AS r",
            [v.queue_id,v.sale_id]
        )).rows[0].r;

    await assert.rejects(()=>db.query(
        "SELECT pos_v2.ack_sales_export($1,$2::uuid)",
        [v.queue_id,"00000000-0000-0000-0000-000000000000"]
    ));

    assert.equal((await exportar()).length,1);

    console.log("OK: Confirmacion incorrecta rechazada");

    assert.equal((await confirmar()).duplicado,false);
    assert.equal((await confirmar()).duplicado,true);
    assert.equal((await exportar()).length,0);

    console.log("OK: Confirmacion sin duplicados");

    const stock = await db.query(
        "SELECT stock FROM pos_v2.inventory WHERE code='TEST330'"
    );

    assert.equal(stock.rows[0].stock,0);

    const total = await db.query(
        "SELECT count(*)::int AS n FROM pos_v2.sales"
    );

    assert.equal(total.rows[0].n,1);

    console.log("OK: Inventario y venta intactos");
    console.log("TODAS LAS PRUEBAS APROBADAS");

} finally {
    await db.close();
}