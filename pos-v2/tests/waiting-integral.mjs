import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";

const db = new PGlite();

try {
    for (const f of readdirSync("pos-v2/sql").filter(f => f.endsWith(".sql")).sort()) {
        try {
    const sql = readFileSync("pos-v2/sql/" + f, "utf8")
        .replace(/^\uFEFF/, "");

    await db.exec(sql);

    console.log("OK SQL:", f);
} catch (e) {
    throw new Error("SQL " + f + ": " + e.message);
}
    }

    await db.exec(`
        INSERT INTO pos_v2.products(code,name,normal_price)
        VALUES ('TEST094','POLO PRUEBA',15);

        INSERT INTO pos_v2.inventory(code,stock)
        VALUES ('TEST094',0);
    `);


    await db.query(
        "SELECT pos_v2.initialize_inventory($1,$2::jsonb)",
        [
            "SNAPSHOT_TEST_WAIT_001",
            JSON.stringify([{code:"TEST094",stock:100}])
        ]
    );

    console.log("OK: Inventario local inicializado");

    const id = "PRUEBA_BLOQUE94_0001";
    const vendedor = "CAJERO PILOTO";
    const items = [{code:"TEST094",quantity:3,price:10}];
    const pagos = [{method:"EFECTIVO",amount:30}];

    const consultar = async (sql,params=[]) =>
        (await db.query(sql,params)).rows[0].r;

    const stock = async () =>
        Number(await consultar(
            "SELECT stock AS r FROM pos_v2.inventory WHERE code='TEST094'"
        ));

    const borrador = await consultar(
        "SELECT pos_v2.save_waiting_sale($1,$2,$3,$4::jsonb,0) AS r",
        [id,vendedor,"PRUEBA 94",JSON.stringify({items,pagos})]
    );

    assert.equal(borrador.ok,true);
    assert.equal(await stock(),100);
    console.log("OK: Guardar en espera no descuenta stock");

    const recuperado = await consultar(
        "SELECT pos_v2.get_waiting_sale($1::uuid,$2) AS r",
        [borrador.idBorrador,vendedor]
    );

    assert.equal(recuperado.idOperacion,id);
    console.log("OK: Venta recuperada con su ID original");

    const confirmar = () => consultar(
        "SELECT pos_v2.confirm_and_print($1,$2,$3::jsonb,$4::jsonb) AS r",
        [id,vendedor,JSON.stringify(items),JSON.stringify(pagos)]
    );

    const inicio = performance.now();
    const venta = await confirmar();

    assert.equal(venta.ok,true);
    assert.equal(Number(venta.total),30);
    assert.equal(await stock(),97);

    console.log("OK: Cobro confirmado");
    console.log("Motor local:",(performance.now()-inicio).toFixed(2),"ms");

    const lista = await consultar(
        "SELECT pos_v2.list_waiting_sales($1) AS r",
        [vendedor]
    );

    assert.equal(lista.carritos.length,0);
    console.log("OK: Carrito cerrado automaticamente");

    const duplicada = await confirmar();

    assert.equal(duplicada.duplicada,true);
    assert.equal(await stock(),97);

    console.log("OK: Venta duplicada bloqueada");
    console.log("OK: Stock final correcto: 97");

    assert.equal(Number(await consultar(
        "SELECT count(*) AS r FROM pos_v2.sales"
    )),1);

    console.log("OK: Una sola venta registrada");

 } catch (e) {
    console.error("ERROR EXACTO:", e.message);
    process.exitCode = 1;
} finally {
    await db.close();
}
