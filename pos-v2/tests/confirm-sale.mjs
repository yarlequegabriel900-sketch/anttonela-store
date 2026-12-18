import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

const db = new PGlite();

try {
    for (const f of ["001_schema.sql", "002_confirm_sale.sql"]) {
        await db.exec(
            fs.readFileSync("pos-v2/sql/" + f, "utf8")
              .replace(/^\uFEFF/, "")
        );
    }

    await db.exec(`
        INSERT INTO pos_v2.products
        (code, name, normal_price)
        VALUES
        ('TEST001', 'POLO PRUEBA', 15),
        ('TEST002', 'SHORT PRUEBA', 20),
        ('TEST003', 'SIN INVENTARIO', 10);

        INSERT INTO pos_v2.inventory (code, stock)
        VALUES ('TEST001', 100), ('TEST002', 2);
    `);

    async function cobrar(id, items, payments) {
        const inicio = performance.now();

        const r = await db.query(
            "SELECT pos_v2.confirm_sale($1,$2,$3::jsonb,$4::jsonb) AS resultado",
            [id, "CAJERO PRUEBA", JSON.stringify(items),
             JSON.stringify(payments)]
        );

        return {
            ...r.rows[0].resultado,
            ms: Number((performance.now() - inicio).toFixed(2))
        };
    }

    async function stock(code) {
        const r = await db.query(
            "SELECT stock FROM pos_v2.inventory WHERE code=$1",
            [code]
        );
        return r.rows[0].stock;
    }

    const items = [
        {code:"TEST001", quantity:3, price:10}
    ];

    const pagos = [
        {method:"EFECTIVO", amount:50}
    ];

    const venta = await cobrar("TEST-OPERACION-0001", items, pagos);

    assert.equal(venta.ok, true);
    assert.equal(Number(venta.total), 30);
    assert.equal(Number(venta.savings), 15);
    assert.equal(Number(venta.change), 20);
    assert.equal(await stock("TEST001"), 97);

    console.log("OK: VENTA NORMAL", venta.ms, "ms");

    const duplicada = await cobrar(
        "TEST-OPERACION-0001", items, pagos
    );

    assert.equal(duplicada.duplicate, true);
    assert.equal(await stock("TEST001"), 97);

    console.log("OK: DUPLICADO SIN DESCONTAR STOCK");

    await assert.rejects(() => cobrar(
        "TEST-OPERACION-0001",
        [{code:"TEST001", quantity:1, price:10}],
        pagos
    ));

    console.log("OK: ID REUTILIZADO BLOQUEADO");

    const faltante = await cobrar(
        "TEST-OPERACION-0002",
        [{code:"TEST002", quantity:5, price:10}],
        [{method:"YAPE", amount:50}]
    );

    assert.equal(await stock("TEST002"), 0);

    const pendiente = await db.query(
        "SELECT quantity FROM pos_v2.pending_stock WHERE sale_id=$1",
        [faltante.sale_id]
    );

    assert.equal(pendiente.rows[0].quantity, 3);

    console.log("OK: VENTA SIN STOCK Y FALTANTES");

    await assert.rejects(() => cobrar(
        "TEST-OPERACION-0003",
        items,
        [{method:"YAPE", amount:5}]
    ));

    assert.equal(await stock("TEST001"), 97);

    console.log("OK: PAGO INSUFICIENTE BLOQUEADO");

    await assert.rejects(() => cobrar(
        "TEST-OPERACION-0004",
        [
            {code:"TEST001", quantity:1, price:10},
            {code:"TEST003", quantity:1, price:10}
        ],
        [{method:"YAPE", amount:20}]
    ));

    assert.equal(await stock("TEST001"), 97);

    const conteo = await db.query(
        "SELECT count(*)::int AS total FROM pos_v2.sales"
    );

    assert.equal(conteo.rows[0].total, 2);

    console.log("OK: REVERSION COMPLETA ANTE ERROR");

    const tiempos = [];

    for (let i = 0; i < 30; i++) {
        const r = await cobrar(
            "TEST-VELOCIDAD-" + String(i).padStart(5,"0"),
            [{code:"TEST001", quantity:1, price:10}],
            [{method:"YAPE", amount:10}]
        );

        tiempos.push(r.ms);
    }

    assert.equal(await stock("TEST001"), 67);

    const cola = await db.query(
        "SELECT count(*)::int AS total FROM pos_v2.sync_queue"
    );

    assert.equal(cola.rows[0].total, 32);

    console.log("OK: COLA DE SINCRONIZACION");
    console.log("-----------------------------");
    console.log("VENTAS DE VELOCIDAD:", tiempos.length);
    console.log("MINIMO:", Math.min(...tiempos), "ms");
    console.log("MAXIMO:", Math.max(...tiempos), "ms");
    console.log("PROMEDIO:",
        (tiempos.reduce((a,b)=>a+b,0)/tiempos.length).toFixed(2),
        "ms"
    );
    console.log("TODAS LAS PRUEBAS SUPERADAS");

} finally {
    await db.close();
}
