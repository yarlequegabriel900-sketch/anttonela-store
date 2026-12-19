import assert from "node:assert/strict";
import {PGlite} from "@electric-sql/pglite";
import fs from "node:fs";

import {
    validarCredencialERP,
    crearServicioERP
} from "../server/erp-sync.mjs";

const secreto="a".repeat(96);

assert.equal(validarCredencialERP(secreto,secreto),true);
assert.equal(validarCredencialERP("incorrecto",secreto),false);
assert.equal(validarCredencialERP(secreto,undefined),false);

console.log("OK: Credencial privada validada");

const db=new PGlite();

try{

    for(const archivo of fs.readdirSync("pos-v2/sql")
        .filter(x=>x.endsWith(".sql")).sort()){

        await db.exec(
            fs.readFileSync("pos-v2/sql/"+archivo,"utf8")
                .replace(/^\uFEFF/,"")
        );
    }

    const servicio=crearServicioERP(db);

    const diagnostico=await servicio.ejecutar({
        accion:"diagnostico"
    });

    assert.equal(diagnostico.catalogo,true);
    assert.equal(diagnostico.inventario,true);

    console.log("OK: Diagnostico de base");

    const producto={
        code:"TEST001",
        name:"Polo prueba",
        normal_price:15,
        wholesale_price:10
    };

    await servicio.ejecutar({
        accion:"catalogo",
        productos:[producto]
    });

    console.log("OK: Nuevo codigo sincronizado");

    const movimiento={
        accion:"movimiento",
        event_id:"ERP_TRANSFER_000001",
        code:"TEST001",
        type:"TRANSFER_IN",
        quantity:100
    };


    await assert.rejects(
        () => servicio.ejecutar(movimiento),
        /Inventario inicial pendiente/
    );

    await db.query(
        "SELECT pos_v2.initialize_inventory($1,$2::jsonb)",
        [
            "SNAPSHOT_TEST_ERP_001",
            JSON.stringify([{code:"TEST001",stock:0}])
        ]
    );

    console.log("OK: Inventario local inicializado");

    await servicio.ejecutar(movimiento);

    const duplicado=await servicio.ejecutar(movimiento);

    assert.equal(duplicado.duplicado,true);

    await servicio.ejecutar({
        accion:"catalogo",
        productos:[{...producto,normal_price:18}]
    });

    const r=await db.query(`
        SELECT p.normal_price,i.stock
        FROM pos_v2.products p
        JOIN pos_v2.inventory i USING(code)
        WHERE p.code='TEST001'
    `);

    assert.equal(Number(r.rows[0].normal_price),18);
    assert.equal(Number(r.rows[0].stock),100);

    console.log("OK: Transferencia sin duplicados");
    console.log("OK: Precio actualizado sin modificar stock");

    await assert.rejects(()=>servicio.ejecutar({
        accion:"eliminar_ventas"
    }));

    await assert.rejects(()=>servicio.ejecutar({
        accion:"movimiento",
        ...movimiento,
        quantity:1.5
    }));

    console.log("OK: Operaciones invalidas rechazadas");
    console.log("OK: TODAS LAS PRUEBAS APROBADAS");

}finally{
    await db.close();
}