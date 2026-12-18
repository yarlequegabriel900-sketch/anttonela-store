export function prepararTextoTicketEpsonTiendaV1(r) {
    if (!r || r.ok !== true || r.duplicada === true ||
        !Array.isArray(r.productos)) {
        throw new Error("Venta no valida para impresion");
    }

    const ancho = 42;
    const separador = "-".repeat(ancho);

    function dinero(v) {
        return "S/ " + Number(v || 0).toFixed(2);
    }

    function limpiar(v) {
        return String(v || "").split(String.fromCharCode(10)).join(" ").split(String.fromCharCode(13)).join(" ").trim();
    }

    function envolver(v,n) {
        const resultado = [];
        let s = limpiar(v);
        while (s.length > n) {
            let corte = s.lastIndexOf(" ",n);
            if (corte <= 0) corte = n;
            resultado.push(s.slice(0,corte));
            s = s.slice(corte).trim();
        }
        if (s) resultado.push(s);
        return resultado.length ? resultado : [""];
    }

    let normal = 0;
    let aplicado = 0;
    let ahorroParcial = false;

    const productos = r.productos.map(function(p) {
        const cantidad = Number(p.cantidad || 0);
        const precio = Number(p.precioAplicado !== undefined ? p.precioAplicado : p.precio);
        const subtotal = Number(p.subtotal !== undefined ? p.subtotal : cantidad * precio);
        const original = Number(p.precioOriginal);

        if (Number.isFinite(original) && original > 0 &&
            Number.isFinite(subtotal) && subtotal >= 0 &&
            Number.isFinite(cantidad) && cantidad > 0) {

            normal += original * cantidad;
            aplicado += subtotal;

        } else {
            ahorroParcial = true;
        }

        const cod = limpiar(p.codigo);
        const desc = limpiar(p.descripcion || p.codigo || "PRODUCTO");

        return {
            descripcion: cod && !desc.startsWith(cod) ? cod + " " + desc : desc,
            cantidad: String(cantidad),
            precio: precio.toFixed(2),
            total: subtotal.toFixed(2)
        };
    });

    const wc = Math.max(4,...productos.map(p => p.cantidad.length));
    const wp = Math.max(6,...productos.map(p => p.precio.length));
    const wt = Math.max(7,...productos.map(p => p.total.length));
    const wd = ancho - wc - wp - wt - 3;

    if (wd < 11) throw new Error("Importes demasiado grandes para ticket");

    function fila(d,c,p,t) {
        return d.padEnd(wd)+" "+
            c.padStart(wc)+" "+
            p.padStart(wp)+" "+
            t.padStart(wt);
    }

    const texto = [
        "PRENDAS ANTTONELA",
        "TIENDA FISICA",
        separador,
        "VENTA: " + limpiar(r.numero),
        "FECHA: " + limpiar(r.fecha),
        "VENDEDOR: " + limpiar(r.vendedor),
        "CLIENTE: " + limpiar(r.nombreCliente || "GENERAL"),
        r.ceCliente ? "CE: " + limpiar(r.ceCliente) : "DNI: " + limpiar(r.dniCliente || "*********"),
        separador,
        fila("DESCRIPCION","CANT","P.UNIT","TOTAL"),
        separador
    ];

    productos.forEach(function(p) {
        envolver(p.descripcion,wd).forEach(function(d,i) {
            texto.push(fila(
                d,
                i===0 ? p.cantidad : "",
                i===0 ? p.precio : "",
                i===0 ? p.total : ""
            ));
        });
    });

    texto.push(separador);
    texto.push("TOTAL: " + dinero(r.total));

    const pagos = r.pagos || {};

    ["efectivo","yape","plin","otros"].forEach(function(m) {
        if (Number(pagos[m] || 0) > 0) {
            texto.push(m.toUpperCase()+": "+dinero(pagos[m]));
        }
    });

    texto.push("RECIBIDO: "+dinero(r.recibido));
    texto.push("VUELTO: "+dinero(r.vuelto));
    texto.push(separador);

    const ahorro = Math.max(0,Math.round((normal-aplicado)*100)/100);

    if (normal > 0) {
        texto.push("PRECIO NORMAL: "+dinero(normal));
        texto.push("PRECIO APLICADO: "+dinero(aplicado));

        if (ahorroParcial) {
            texto.push("AHORRO PARCIAL");
        }

        texto.push("HOY AHORRASTE");
        texto.push(dinero(ahorro)+" ("+(ahorro/normal*100).toFixed(2)+"%)");
    } else {
        texto.push("HOY AHORRASTE");
        texto.push("NO DISPONIBLE");
    }

    texto.push("CONSTANCIA INTERNA DE VENTA");
    texto.push("NO VALIDA COMO COMPROBANTE SUNAT");
    texto.push("GRACIAS POR SU COMPRA");

    return texto.join(String.fromCharCode(10));
}
