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

    const bridge = async () =>
        (await db.query(`
            SELECT pos_v2.erp_inventory_bridge() AS r
        `)).rows[0].r;

    assert.equal((await bridge()).aplicar,false);
    assert.equal((await bridge()).autoridad,"ERP");

    console.log("OK: ERP conserva autoridad");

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

    await db.query(`
        SELECT pos_v2.initialize_from_shadow(
            $1,$2::timestamptz
        )
    `,["TEST_BRIDGE_000001",fecha]);

    await db.exec(`
        UPDATE pos_v2.inventory_authority
        SET mode='TRANSITION'
    `);

    assert.equal((await bridge()).aplicar,false);

    console.log("OK: Transicion protegida");

    await db.exec(`
        UPDATE pos_v2.inventory_authority
        SET mode='POS_V2'
    `);

    const inicial = await bridge();

    assert.equal(inicial.aplicar,true);
    assert.equal(inicial.productos,2);
    assert.equal(inicial.inventario[0].stock,100);

    await db.query(`
        SELECT pos_v2.apply_inventory_event(
            'TEST_BRIDGE_MOV_0001',
            'TEST001',
            'TRANSFER_IN',
            20
        )
    `);

    const actualizado = await bridge();

    assert.equal(actualizado.inventario[0].stock,120);
    assert.equal(actualizado.inventario[1].stock,50);

    console.log("OK: Transferencia reflejada");

    await db.query(`
        SELECT pos_v2.apply_inventory_event(
            'TEST_BRIDGE_MOV_0001',
            'TEST001',
            'TRANSFER_IN',
            20
        )
    `);

    assert.equal(
        (await bridge()).inventario[0].stock,
        120
    );

    console.log("OK: Sin doble incremento");
    console.log("OK: Exportacion de inventario");
    console.log("INTEGRACION SQL APROBADA");

}finally{
    await db.close();
}