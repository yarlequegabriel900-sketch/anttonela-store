function posV2PrepararInventario_(filas, productos) {

    var inventario = [];
    var errores = [];
    var advertencias = [];
    var conteo = Object.create(null);
    var catalogo = Object.create(null);
    var encontrados = Object.create(null);

    productos.forEach(function(p) {
        catalogo[p.code] = true;
    });

    filas.forEach(function(fila) {
        var codigo = String(fila[0] || "")
            .trim().toUpperCase();

        if (codigo) {
            conteo[codigo] = (conteo[codigo] || 0) + 1;
        }
    });

    filas.forEach(function(fila) {

        var codigo = String(fila[0] || "")
            .trim().toUpperCase();

        if (!codigo) return;

        if (conteo[codigo] !== 1) {
            errores.push(codigo + ": duplicado en Entradas");
            return;
        }

        if (!catalogo[codigo]) {
            errores.push(codigo + ": ausente en Registros");
            return;
        }

        var stock = fila[14];

        if (stock === "" || stock === null) {
            advertencias.push(codigo + ": stock vacio");
            stock = 0;
        }

        if (typeof stock !== "number" ||
            !Number.isSafeInteger(stock) ||
            stock < 0 ||
            stock > 2147483647) {

            errores.push(codigo + ": stock invalido");
            return;
        }

        encontrados[codigo] = true;

        inventario.push({
            code: codigo,
            stock: stock
        });
    });

    productos.forEach(function(p) {
        if (!encontrados[p.code]) {
            advertencias.push(
                p.code + ": sin inventario valido en Entradas"
            );
        }
    });

    inventario.sort(function(a,b) {
        return a.code.localeCompare(b.code);
    });

    return {
        inventario: inventario,
        errores: errores,
        advertencias: advertencias,
        unidades: inventario.reduce(function(total,p) {
            return total + p.stock;
        },0)
    };
}

function posV2LeerInventarioERP_() {

    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (!ss) {
        throw new Error("ERP no disponible");
    }

    var hoja = ss.getSheetByName("Entradas");

    if (!hoja) {
        throw new Error("Entradas no disponible");
    }

    var catalogo = posV2LeerCatalogoERP_();

    if (catalogo.errores.length) {
        throw new Error(
            "Registros contiene errores: " +
            catalogo.errores.length
        );
    }

    var ultima = hoja.getLastRow();

    if (ultima < 3) {
        throw new Error("Inventario vacio");
    }

    var filas = hoja.getRange(
        3,8,ultima-2,15
    ).getValues();

    return posV2PrepararInventario_(
        filas,
        catalogo.productos
    );
}

function posV2DiagnosticoInventarioERP() {

    var resultado = posV2LeerInventarioERP_();

    var resumen = {
        codigos: resultado.inventario.length,
        unidades: resultado.unidades,
        errores: resultado.errores.length,
        advertencias: resultado.advertencias.length,
        detalleErrores: resultado.errores.slice(0,30),
        detalleAdvertencias:
            resultado.advertencias.slice(0,30)
    };

    console.log(JSON.stringify(resumen));

    return resumen;
}
function posV2RevisarCodigosPendientes(){

    var ss = SpreadsheetApp.getActiveSpreadsheet();

    var codigos = [
        "A0054",
        "A0177",
        "A0330",
        "A0714",
        "A0999"
    ];

    var registros = ss.getSheetByName("Registros");
    var entradas = ss.getSheetByName("Entradas");

    var r = registros.getRange(
        3,7,registros.getLastRow()-2,14
    ).getValues();

    var e = entradas.getRange(
        3,8,entradas.getLastRow()-2,15
    ).getValues();

    var resultado = codigos.map(function(codigo){

        var datos = {
            codigo:codigo,
            registros:[],
            entradas:[]
        };

        r.forEach(function(f,i){

            if(String(f[0]).trim().toUpperCase()===codigo){

                datos.registros.push({
                    fila:i+3,
                    descripcion:f[2],
                    precioMayorista:f[9],
                    precioNormal:f[13]
                });
            }
        });

        e.forEach(function(f,i){

            if(String(f[0]).trim().toUpperCase()===codigo){

                datos.entradas.push({
                    fila:i+3,
                    descripcion:f[1],
                    stockTienda:f[14]
                });
            }
        });

        return datos;
    });

    console.log(JSON.stringify(resultado));

    return resultado;
}