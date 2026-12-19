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

    const consultar = async () =>
        (await db.query(`
            SELECT pos_v2.validate_inventory_cutover() AS r
        `)).rows[0].r;

    assert.equal((await consultar()).ok,false);

    console.log("OK: Sin captura no permite inicializar");

    await db.query(`
        SELECT pos_v2.sync_catalog($1::jsonb)
    `,[JSON.stringify([
        {
            code:"TEST001",
            name:"POLO",
            normal_price:15,
            wholesale_price:10
        },
        {
            code:"TEST002",
            name:"BLUSA",
            normal_price:null,
            wholesale_price:null
        }
    ])]);

    const fecha = new Date().toISOString();

    await db.query(`
        SELECT pos_v2.refresh_inventory_shadow(
            $1::timestamptz,$2::jsonb
        )
    `,[fecha,JSON.stringify([
        {code:"TEST001",stock:100},
        {code:"TEST002",stock:50}
    ])]);

    const diagnostico = await consultar();

    assert.equal(diagnostico.ok,true);
    assert.equal(diagnostico.productos,2);
    assert.equal(Number(diagnostico.unidades),150);

    console.log("OK: Catalogo e inventario conciliados");

    await assert.rejects(()=>db.query(`
        SELECT pos_v2.initialize_from_shadow(
            $1,$2::timestamptz
        )
    `,[
        "TEST_CUTOVER_000001",
        "2020-01-01T00:00:00Z"
    ]));

    console.log("OK: Captura incorrecta rechazada");

    await db.query(`
        SELECT pos_v2.initialize_from_shadow(
            $1,$2::timestamptz
        )
    `,["TEST_CUTOVER_000001",fecha]);

    const inventario = await db.query(`
        SELECT sum(stock) AS unidades
        FROM pos_v2.inventory
    `);

    assert.equal(
        Number(inventario.rows[0].unidades),150
    );

    console.log("OK: Inicializacion definitiva local");

    const movimiento = await db.query(`
        SELECT pos_v2.apply_inventory_event(
            'TEST_TRANSFER_000001',
            'TEST001',
            'TRANSFER_IN',
            20
        ) AS r
    `);

    assert.equal(
        movimiento.rows[0].r.stockResultante,120
    );

    const duplicado = await db.query(`
        SELECT pos_v2.apply_inventory_event(
            'TEST_TRANSFER_000001',
            'TEST001',
            'TRANSFER_IN',
            20
        ) AS r
    `);

    assert.equal(
        duplicado.rows[0].r.duplicado,true
    );

    assert.equal(
        duplicado.rows[0].r.stockResultante,120
    );

    console.log("OK: Transferencia sin duplicar stock");

    await db.query(`
        SELECT pos_v2.apply_inventory_event(
            'TEST_ADJUSTMENT_000001',
            'TEST001',
            'ADJUSTMENT',
            -10
        )
    `);

    await db.query(`
        SELECT pos_v2.apply_inventory_event(
            'TEST_RETURN_000001',
            'TEST002',
            'RETURN',
            5
        )
    `);

    await db.query(`
        SELECT pos_v2.apply_inventory_event(
            'TEST_TRANSFER_000002',
            'TEST001',
            'TRANSFER_OUT',
            -15
        )
    `);

    const final = await db.query(`
        SELECT code,stock
        FROM pos_v2.inventory
        ORDER BY code
    `);

    assert.equal(final.rows[0].stock,95);
    assert.equal(final.rows[1].stock,55);

    console.log("OK: Correcciones");
    console.log("OK: Devoluciones");
    console.log("OK: Salidas de tienda");

    await assert.rejects(()=>db.query(`
        SELECT pos_v2.initialize_from_shadow(
            $1,$2::timestamptz
        )
    `,["TEST_CUTOVER_000002",fecha]));

    console.log("OK: Segunda inicializacion bloqueada");
    console.log("TODAS LAS PRUEBAS APROBADAS");

}finally{
    await db.close();
}