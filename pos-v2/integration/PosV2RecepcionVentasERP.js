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

function posV2BuscarOperacionERP_(hoja,id) {

    if (hoja.getLastRow() < 2) return [];

    return hoja.getRange(
        2,1,hoja.getLastRow()-1,1
    ).createTextFinder(id)
        .matchEntireCell(true)
        .matchCase(true)
        .findAll();
}

function posV2ValidarEncabezadosERP_(hoja,esperados) {

    if (!hoja) {
        throw new Error("Hoja requerida inexistente");
    }

    var actuales = hoja.getRange(
        1,1,1,esperados.length
    ).getDisplayValues()[0];

    esperados.forEach(function(v,i){

        if (String(actuales[i]).trim().toUpperCase() !== v) {
            throw new Error(
                "Encabezado incompatible: "+
                hoja.getName()+" columna "+(i+1)
            );
        }
    });
}

function posV2PrepararHojasRecepcionERP() {

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var lock = LockService.getScriptLock();

    lock.waitLock(10000);

    try {

        var ventas = ss.getSheetByName("POS_VENTAS_TIENDA");
        var detalles = ss.getSheetByName("POS_DETALLE_TIENDA");

        posV2ValidarEncabezadosERP_(ventas,[
            "ID OPERACION","NUMERO VENTA","FECHA",
            "VENDEDOR","TOTAL","EFECTIVO","YAPE",
            "PLIN","OTROS","RECIBIDO","VUELTO",
            "ESTADO","IMPRESION"
        ]);

        posV2ValidarEncabezadosERP_(detalles,[
            "ID OPERACION","NUMERO VENTA","FECHA",
            "CODIGO","DESCRIPCION","CANTIDAD",
            "PRECIO ORIGINAL","PRECIO APLICADO",
            "SUBTOTAL"
        ]);

        var control = ss.getSheetByName("POS_V2_SYNC_VENTAS");

        if (!control) {

            control = ss.insertSheet("POS_V2_SYNC_VENTAS");

            control.getRange(1,1,1,6).setValues([[
                "ID OPERACION",
                "SALE ID",
                "QUEUE ID",
                "FECHA RECEPCION",
                "ESTADO",
                "FALTANTES JSON"
            ]]);

            control.setFrozenRows(1);
        }

        SpreadsheetApp.flush();

        console.log("OK: Hojas de recepcion preparadas");

        return {ok:true};

    } finally {
        lock.releaseLock();
    }
}

function posV2AmpliarFilasERP_(hoja,ultima,requests) {

    var faltan = ultima-hoja.getMaxRows();

    if (faltan>0) {

        requests.push({
            appendDimension:{
                sheetId:hoja.getSheetId(),
                dimension:"ROWS",
                length:faltan
            }
        });
    }
}

function posV2RegistrarVentaERP_(registro) {

    var datos = posV2PrepararVentaERP_(registro);

    var lock = LockService.getScriptLock();

    lock.waitLock(10000);

    try {

        var ss = SpreadsheetApp.getActiveSpreadsheet();

        var ventas = ss.getSheetByName("POS_VENTAS_TIENDA");
        var detalles = ss.getSheetByName("POS_DETALLE_TIENDA");
        var control = ss.getSheetByName("POS_V2_SYNC_VENTAS");

        if (!ventas || !detalles || !control) {
            throw new Error("Preparar hojas de recepcion");
        }

        var existentes = posV2BuscarOperacionERP_(
            control,datos.id
        );

        if (existentes.length>1) {
            throw new Error("Control duplicado");
        }

        if (existentes.length===1) {

            var anterior = control.getRange(
                existentes[0].getRow(),1,1,6
            ).getValues()[0];

            if (
                String(anterior[1]) !== String(registro.sale_id) ||
                String(anterior[2]) !== String(registro.queue_id) ||
                anterior[4] !== "REGISTRADA"
            ) {
                throw new Error("Exportacion incompatible");
            }

            if (
                posV2BuscarOperacionERP_(ventas,datos.id).length !== 1 ||
                posV2BuscarOperacionERP_(detalles,datos.id).length !== datos.detalles.length
            ) {
                throw new Error("Registro anterior incompleto");
            }

            return {ok:true,duplicado:true};
        }

        if (
            posV2BuscarOperacionERP_(ventas,datos.id).length ||
            posV2BuscarOperacionERP_(detalles,datos.id).length
        ) {
            throw new Error("Operacion existente sin control");
        }

        var filaVenta = ventas.getLastRow()+1;
        var filaDetalle = detalles.getLastRow()+1;
        var filaControl = control.getLastRow()+1;

        var requests = [];

        posV2AmpliarFilasERP_(ventas,filaVenta,requests);

        posV2AmpliarFilasERP_(
            detalles,
            filaDetalle+datos.detalles.length-1,
            requests
        );

        posV2AmpliarFilasERP_(control,filaControl,requests);

        requests.push(
            posV2SolicitudFilaERP_(
                ventas,filaVenta,1,[datos.cabecera]
            )
        );

        requests.push(
            posV2SolicitudFilaERP_(
                ventas,filaVenta,16,[[
                    datos.nombreCliente,
                    datos.dniCliente
                ]]
            )
        );

        if (datos.ceCliente) {

            var columnaCE = columnaCarnetTiendaV1_(
                ventas,false
            );

            if (!columnaCE) {
                throw new Error("Falta encabezado de CE");
            }

            requests.push(
                posV2SolicitudFilaERP_(
                    ventas,filaVenta,columnaCE,[[datos.ceCliente]]
                )
            );
        }

        requests.push(
            posV2SolicitudFilaERP_(
                detalles,filaDetalle,1,datos.detalles
            )
        );

        requests.push(
            posV2SolicitudFilaERP_(
                control,filaControl,1,[[
                    datos.id,
                    String(registro.sale_id),
                    String(registro.queue_id),
                    new Date().toISOString(),
                    "REGISTRADA",
                    JSON.stringify(datos.faltantes)
                ]]
            )
        );

        Sheets.Spreadsheets.batchUpdate(
            {requests:requests},
            ss.getId()
        );

        return {ok:true,duplicado:false};

    } finally {
        lock.releaseLock();
    }
}

function posV2RecibirVentasERP() {

    var propiedades = PropertiesService.getScriptProperties();

    if (
        propiedades.getProperty(
            "POS_V2_RECEPCION_VENTAS_ACTIVA"
        ) !== "true"
    ) {
        return {ok:false,mensaje:"Recepcion desactivada"};
    }

    var respuesta = posV2EnviarERP_({
        accion:"ventas_pendientes",
        limite:20
    });

    if (!Array.isArray(respuesta.ventas)) {
        throw new Error("Respuesta de exportacion invalida");
    }

    var procesadas=0;
    var errores=[];

    respuesta.ventas.forEach(function(registro){

        try {

            var resultado=posV2RegistrarVentaERP_(registro);

            if (!resultado.ok) {
                throw new Error("Registro no confirmado");
            }

            var ack=posV2EnviarERP_({
                accion:"confirmar_exportacion",
                queue_id:registro.queue_id,
                sale_id:registro.sale_id
            });

            if (!ack.ok) {
                throw new Error("Confirmacion pendiente");
            }

            procesadas++;

        } catch(e) {

            errores.push({
                idOperacion:registro.idOperacion,
                mensaje:e.message
            });
        }
    });

    var resumen={
        ok:errores.length===0,
        procesadas:procesadas,
        errores:errores
    };

    console.log(JSON.stringify(resumen));

    return resumen;
}