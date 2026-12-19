import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";

import {
    crearCatalogoMemoria
} from "../client/catalog-cache.mjs";

const cache=crearCatalogoMemoria();

const productos=Array.from(
    {length:5000},
    (_,i)=>({
        codigo:"A"+String(i).padStart(4,"0"),
        descripcion:"Polo algodon modelo "+i,
        precioSugerido:15,
        precioNormal:20,
        stock:100
    })
);

productos[1].descripcion="Polo niño algodón";
productos[1].stock=0;
productos[1].precioSugerido=null;

const inicio=performance.now();

cache.cargar(productos);

console.log(
    "Carga de 5000 productos:",
    (performance.now()-inicio).toFixed(2),"ms"
);

assert.equal(cache.cantidad(),5000);

assert.equal(
    cache.buscarCodigo("a0001").codigo,
    "A0001"
);

assert.equal(
    cache.buscarCodigo("*A0001*").codigo,
    "A0001"
);

console.log("OK: Codigo manual y delimitadores CODE39");

assert.equal(
    cache.buscarCodigo("A0001").stock,0
);

assert.equal(
    cache.buscarCodigo("A0001").precioSugerido,null
);

console.log("OK: Productos sin stock y sin precio");

assert.equal(
    cache.buscar("nino algodon")[0].codigo,
    "A0001"
);

console.log("OK: Busqueda por descripcion sin tildes");

assert.equal(
    cache.buscar("A0002")[0].codigo,
    "A0002"
);

assert.equal(
    cache.buscarCodigo("INEXISTENTE"),
    null
);

console.log("OK: Busqueda exacta por codigo");

const t1=performance.now();

for(let i=0;i<10000;i++){
    cache.buscarCodigo("A0001");
}

const promedio=(performance.now()-t1)/10000;

console.log(
    "Busqueda promedio por codigo:",
    promedio.toFixed(6),"ms"
);

cache.cargar([
    ...productos,
    {
        codigo:"A9999",
        descripcion:"Producto nuevo",
        precioSugerido:12,
        precioNormal:18,
        stock:20
    }
]);

assert.equal(
    cache.buscarCodigo("A9999").precioSugerido,12
);

console.log("OK: Incorporacion de nuevos codigos");

assert.throws(()=>cache.cargar([
    productos[0],
    productos[0]
]));

assert.equal(cache.cantidad(),5001);

console.log("OK: Catalogo anterior protegido ante errores");
console.log("OK: TODAS LAS PRUEBAS APROBADAS");