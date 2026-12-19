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
            SELECT pos_v2.inventory_operational_status() AS r
        `)).rows[0].r;

    const estado = await consultar();

    assert.equal(estado.autoridad,"ERP");
    assert.equal(estado.inicializado,false);

    console.log("OK: ERP conserva autoridad inicial");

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
    `,["TEST_AUTHORITY_000001",fecha]);

    const movimiento = async (id,tipo,cantidad) =>
        db.query(`
            SELECT pos_v2.apply_inventory_event(
                $1,'TEST001',$2,$3
            ) AS r
        `,[id,tipo,cantidad]);

    await assert.rejects(
        ()=>movimiento(
            "TEST_MOVEMENT_000001",
            "TRANSFER_IN",20
        ),
        /no autorizado/
    );

    assert.equal(
        Number((await consultar()).unidades_definitivas),
        150
    );

    console.log("OK: Movimientos bloqueados mientras ERP controla");

    await db.exec(`
        UPDATE pos_v2.inventory_authority
        SET mode='TRANSITION'
        WHERE singleton=true
    `);

    await assert.rejects(
        ()=>movimiento(
            "TEST_MOVEMENT_000001",
            "TRANSFER_IN",20
        ),
        /no autorizado/
    );

    console.log("OK: Movimientos bloqueados durante transicion");

    await db.exec(`
        UPDATE pos_v2.inventory_authority
        SET mode='POS_V2'
        WHERE singleton=true
    `);

    const transferencia = await movimiento(
        "TEST_MOVEMENT_000001",
        "TRANSFER_IN",20
    );

    assert.equal(
        transferencia.rows[0].r.stockResultante,
        120
    );

    const duplicado = await movimiento(
        "TEST_MOVEMENT_000001",
        "TRANSFER_IN",20
    );

    assert.equal(
        duplicado.rows[0].r.duplicado,true
    );

    await movimiento(
        "TEST_MOVEMENT_000002",
        "ADJUSTMENT",-10
    );

    await movimiento(
        "TEST_MOVEMENT_000003",
        "RETURN",5
    );

    await movimiento(
        "TEST_MOVEMENT_000004",
        "TRANSFER_OUT",-15
    );

    const final = await consultar();

    assert.equal(final.autoridad,"POS_V2");
    assert.equal(Number(final.unidades_definitivas),150);
    assert.equal(Number(final.movimientos),4);
    assert.equal(Number(final.productos_sin_precio),1);

    console.log("OK: Transferencias");
    console.log("OK: Correcciones");
    console.log("OK: Devoluciones");
    console.log("OK: Salidas");
    console.log("OK: Duplicados protegidos");
    console.log("OK: Precios opcionales");
    console.log("TODAS LAS PRUEBAS APROBADAS");

}finally{
    await db.close();
}