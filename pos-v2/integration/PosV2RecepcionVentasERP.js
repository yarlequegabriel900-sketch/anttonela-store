function posV2PrepararVentaERP_(registro) {

    var v = registro.venta;
    var id = String(registro.idOperacion || "");

    if (!/^[a-zA-Z0-9_-]{16,80}$/.test(id)) {
        throw new Error("Operacion invalida");
    }

    if (!v || !v.ok || !v.numero ||
        !Array.isArray(v.productos) ||
        !v.productos.length) {
        throw new Error("Venta incompleta");
    }

    var pagos = v.pagos || {};

    var cabecera = [
        id,
        v.numero,
        v.fecha,
        v.vendedor,
        Number(v.total),
        Number(pagos.efectivo || 0),
        Number(pagos.yape || 0),
        Number(pagos.plin || 0),
        Number(pagos.otros || 0),
        Number(v.recibido),
        Number(v.vuelto),
        "CONFIRMADA",
        "POS V2"
    ];

    var detalles = v.productos.map(function(p) {

        return [
            id,
            v.numero,
            v.fecha,
            p.codigo,
            p.descripcion,
            Number(p.cantidad),
            p.precioOriginal == null
                ? ""
                : Number(p.precioOriginal),
            Number(p.precioAplicado),
            Number(p.subtotal)
        ];
    });

    return {
        id:id,
        cabecera:cabecera,
        detalles:detalles,
        nombreCliente:String(v.nombreCliente || ""),
        dniCliente:String(v.dniCliente || ""),
        ceCliente:String(v.ceCliente || ""),
        faltantes:registro.faltantes || []
    };
}

function posV2CeldaERP_(valor) {

    if (typeof valor === "number") {

        if (!Number.isFinite(valor)) {
            throw new Error("Numero invalido");
        }

        return {
            userEnteredValue:{numberValue:valor}
        };
    }

    return {
        userEnteredValue:{
            stringValue:String(valor == null ? "" : valor)
        }
    };
}

function posV2SolicitudFilaERP_(hoja,fila,columna,valores) {

    return {
        updateCells:{
            start:{
                sheetId:hoja.getSheetId(),
                rowIndex:fila-1,
                columnIndex:columna-1
            },
            rows:valores.map(function(r){
                return {
                    values:r.map(posV2CeldaERP_)
                };
            }),
            fields:"userEnteredValue"
        }
    };
}

function posV2DiagnosticoRecepcionVentasERP() {

    var ss = SpreadsheetApp.getActiveSpreadsheet();

    var nombres = [
        "POS_VENTAS_TIENDA",
        "POS_DETALLE_TIENDA"
    ];

    var resultado = nombres.map(function(nombre){

        var h = ss.getSheetByName(nombre);

        return {
            hoja:nombre,
            existe:!!h,
            filas:h ? h.getLastRow() : 0,
            encabezados:h
                ? h.getRange(
                    1,1,1,h.getLastColumn()
                  ).getDisplayValues()[0]
                : []
        };
    });

    console.log(JSON.stringify(resultado));

    return resultado;
}