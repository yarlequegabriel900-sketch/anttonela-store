function posV2PrecioCatalogo_(valor) {
    if (valor === "" || valor === null) {
        return null;
    }

    if (typeof valor !== "number" ||
        !Number.isFinite(valor) ||
        valor < 0 ||
        valor > 999999) {
        throw new Error("Precio invalido");
    }

    return valor;
}

function posV2PrepararCatalogo_(filas) {

    var productos = [];
    var errores = [];
    var conteo = Object.create(null);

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
            errores.push(codigo + ": duplicado");
            return;
        }

        try {
            var nombre = String(fila[2] || "").trim();

            if (!nombre ||
                nombre.length > 300 ||
                codigo.length > 80) {
                throw new Error("Datos incompletos");
            }

            productos.push({
                code: codigo,
                name: nombre,
                normal_price: posV2PrecioCatalogo_(fila[13]),
                wholesale_price: posV2PrecioCatalogo_(fila[9])
            });

        } catch(e) {
            errores.push(codigo + ": " + e.message);
        }
    });

    return {
        productos: productos,
        errores: errores
    };
}

function posV2LeerCatalogoERP_() {

    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (!ss) {
        throw new Error("ERP no disponible");
    }

    var hoja = ss.getSheetByName("Registros");

    if (!hoja) {
        throw new Error("Registros no disponible");
    }

    var ultima = hoja.getLastRow();

    if (ultima < 4) {
        throw new Error("Catalogo vacio");
    }

    var filas = hoja.getRange(
        4, 7, ultima - 3, 14
    ).getValues();

    return posV2PrepararCatalogo_(filas);
}

function posV2DiagnosticoCatalogoERP() {

    var resultado = posV2LeerCatalogoERP_();

    var resumen = {
        productosValidos: resultado.productos.length,
        errores: resultado.errores.length,
        detalle: resultado.errores.slice(0, 30)
    };

    console.log(JSON.stringify(resumen));

    return resumen;
}

function posV2EnviarERP_(datos) {

    var propiedades = PropertiesService
        .getScriptProperties();

    var secreto = propiedades.getProperty(
        "POS_V2_ERP_SECRET"
    );

    if (!secreto || !/^[a-f0-9]{96}$/.test(secreto)) {
        throw new Error("Credencial ERP no configurada");
    }

    var respuesta = UrlFetchApp.fetch(
        "https://anttonela-pos-v2.vercel.app/api/pos-v2-erp",
        {
            method: "post",
            contentType: "application/json",
            headers: {
                Authorization: "Bearer " + secreto
            },
            payload: JSON.stringify(datos),
            muteHttpExceptions: true
        }
    );

    if (respuesta.getResponseCode() !== 200) {
        throw new Error(
            "API ERP HTTP " + respuesta.getResponseCode()
        );
    }

    var resultado = JSON.parse(
        respuesta.getContentText()
    );

    if (!resultado.ok) {
        throw new Error("Sincronizacion no confirmada");
    }

    return resultado;
}

function posV2ProbarConexionERP() {

    var resultado = posV2EnviarERP_({
        accion: "diagnostico"
    });

    console.log(JSON.stringify(resultado));

    return resultado;
}

function posV2SincronizarCatalogoERP() {

    var propiedades = PropertiesService
        .getScriptProperties();

    if (propiedades.getProperty(
        "POS_V2_CATALOGO_ACTIVO"
    ) !== "true") {
        return {
            ok: false,
            mensaje: "Sincronizacion desactivada"
        };
    }

    var lock = LockService.getScriptLock();

    if (!lock.tryLock(1)) {
        return {
            ok: false,
            mensaje: "ERP ocupado"
        };
    }

    var resultado;

    try {
        resultado = posV2LeerCatalogoERP_();
    } finally {
        lock.releaseLock();
    }

    if (resultado.errores.length) {
        throw new Error(
            "Revisar catalogo: " +
            resultado.errores.length + " errores"
        );
    }

    var productos = resultado.productos;

    if (!productos.length) {
        throw new Error("Catalogo vacio");
    }

    var enviados = 0;

    for (var i = 0; i < productos.length; i += 100) {

        var lote = productos.slice(i, i + 100);

        posV2EnviarERP_({
            accion: "catalogo",
            productos: lote
        });

        enviados += lote.length;
    }

    console.log("POS V2 catalogo: " + enviados);

    return {
        ok: true,
        productos: enviados
    };
}