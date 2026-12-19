import { PGlite } from "@electric-sql/pglite";
import { createServer } from "node:http";
import { readFileSync,readdirSync } from "node:fs";
import { crearServicioPOS } from "./pos-service.mjs";
import { crearControladorHTTP } from "./http-handler.mjs";

const db = new PGlite();

for (const f of readdirSync("./pos-v2/sql")
    .filter(x=>x.endsWith(".sql")).sort()) {

    await db.exec(
        readFileSync("./pos-v2/sql/"+f,"utf8")
        .replace(/\uFEFF/g,"")
    );
}

await db.exec(`
    INSERT INTO pos_v2.products
    (code,name,normal_price,wholesale_price)
    VALUES
        ('TEST001','POLO ALGODON',15,10),
        ('TEST002','SHORT DAMA',12,8),
        ('TEST003','POLO NINO',10,6),
        ('TEST004','JEAN DAMA',35,25);

    INSERT INTO pos_v2.inventory(code,stock)
    VALUES
        ('TEST001',100),
        ('TEST002',50),
        ('TEST003',2),
        ('TEST004',20);

    UPDATE pos_v2.settings
    SET value='true'::jsonb
    WHERE key='christmas_event';
`);

const origen = "http://127.0.0.1:3105";

const manejar = crearControladorHTTP({
    servicio:crearServicioPOS(db),
    habilitado:true,
    origenPermitido:origen,

    autenticar:async()=>({
        vendedor:"CAJERO PILOTO",
        rol:"CAJERO"
    })
});

const server = createServer(async(req,res)=>{

    try {

        if (!req.url?.startsWith("/api/pos-v2/")) {
            res.writeHead(404);
            res.end("Ruta no disponible");
            return;
        }

        const accion = req.url.slice(
            "/api/pos-v2/".length
        );

        const request = new Request(
            origen+req.url,
            {
                method:req.method,
                headers:req.headers,
                ...(req.method==="POST"
                    ? {body:req,duplex:"half"}
                    : {})
            }
        );

        const inicio = performance.now();

        const respuesta = await manejar(
            request,accion
        );

        res.writeHead(
            respuesta.status,
            Object.fromEntries(respuesta.headers)
        );

        res.end(
            Buffer.from(await respuesta.arrayBuffer())
        );

        console.log(
            accion,
            respuesta.status,
            (performance.now()-inicio).toFixed(2)+" ms"
        );

    } catch {

        res.writeHead(500);
        res.end("Error del servidor piloto");
    }
});

server.listen(3105,"127.0.0.1",()=>{

    console.log("POS V2 - SERVIDOR LOCAL ACTIVO");
    console.log(origen);
    console.log("BASE TEMPORAL - SIN DATOS REALES");
    console.log("Productos: TEST001 TEST002 TEST003 TEST004");
});

process.on("SIGINT",()=>{

    server.close(async()=>{
        await db.close();
        process.exit(0);
    });
});
