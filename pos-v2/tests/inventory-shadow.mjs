import {PGlite} from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";

const db=new PGlite();

try{
    for(const f of fs.readdirSync("pos-v2/sql")
        .filter(f=>f.endsWith(".sql")).sort()){
        await db.exec(
            fs.readFileSync("pos-v2/sql/"+f,"utf8")
              .replace(/^\uFEFF/,"")
        );
    }

    const base=Date.now()-10000;

    const actualizar=async(ms,productos)=>
        (await db.query(
            `SELECT pos_v2.refresh_inventory_shadow(
                $1::timestamptz,$2::jsonb
            ) AS r`,
            [
                new Date(base+ms).toISOString(),
                JSON.stringify(productos)
            ]
        )).rows[0].r;

    const inicial=[
        {code:"TEST001",stock:100},
        {code:"TEST002",stock:50}
    ];

    const primera=await actualizar(0,inicial);

    assert.equal(primera.unidades,150);
    console.log("OK: Captura inicial");

    const nueva=[
        {code:"TEST001",stock:97},
        {code:"TEST002",stock:50},
        {code:"TEST003",stock:20}
    ];

    const segunda=await actualizar(1000,nueva);

    assert.equal(segunda.productos,3);
    assert.equal(segunda.unidades,167);
    console.log("OK: Ventas y nuevos codigos reflejados");

    const antigua=await actualizar(0,inicial);

    assert.equal(antigua.aplicado,false);
    assert.equal(antigua.motivo,"CAPTURA_ANTIGUA");
    console.log("OK: Capturas antiguas rechazadas");

    const repetida=await actualizar(1000,nueva);

    assert.equal(repetida.motivo,"DUPLICADA");
    console.log("OK: Reintentos sin duplicados");

    await assert.rejects(()=>actualizar(1000,inicial));

    await assert.rejects(()=>actualizar(2000,[
        {code:"TEST001",stock:-5}
    ]));

    await assert.rejects(()=>actualizar(2000,[
        {code:"TEST001",stock:5},
        {code:"TEST001",stock:8}
    ]));

    console.log("OK: Datos inconsistentes rechazados");

    const estado=(await db.query(`
        SELECT
            (SELECT count(*)::int FROM pos_v2.sales) AS ventas,
            (SELECT coalesce(sum(stock),0)::int
                FROM pos_v2.inventory) AS unidades,
            (SELECT count(*)::int
                FROM pos_v2.inventory_initialization) AS inicializado,
            (SELECT total_units::int
                FROM pos_v2.inventory_shadow) AS provisional
    `)).rows[0];

    assert.equal(estado.ventas,0);
    assert.equal(estado.unidades,0);
    assert.equal(estado.inicializado,0);
    assert.equal(estado.provisional,167);

    console.log("OK: Inventario definitivo intacto");

    await db.exec(`
        INSERT INTO pos_v2.products(code,name,normal_price)
        VALUES ('TEST001','PRUEBA',10);

        INSERT INTO pos_v2.inventory(code,stock)
        VALUES ('TEST001',0);

        SELECT pos_v2.initialize_inventory(
            'SNAPSHOT_SHADOW_TEST_001',
            '[{"code":"TEST001","stock":97}]'::jsonb
        );
    `);

    await assert.rejects(
        ()=>actualizar(3000,nueva),
        /Inventario definitivo ya inicializado/
    );

    console.log("OK: Proteccion posterior a inicializacion");
    console.log("TODAS LAS PRUEBAS APROBADAS");

}finally{
    await db.close();
}