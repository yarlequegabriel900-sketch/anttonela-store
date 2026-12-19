function posV2PrecioCatalogo_(valor) {

    if (valor === "" || valor === null ||
        valor === undefined) {
        return null;
    }

    if (typeof valor === "string") {

        var texto = valor.trim().replace(/^S\/\s*/i, "");

        if (!texto) return null;

        if (!/^\d+(?:[.,]\d{1,2})?$/.test(texto)) {
            return null;
        }

        valor = Number(texto.replace(",", "."));
    }

    if (typeof valor !== "number" ||
        !Number.isFinite(valor) ||
        valor < 0 ||
        valor > 999999 ||
        Math.abs(valor * 100 -
            Math.round(valor * 100)) > 0.000001) {

        return null;
    }

    return valor;
}

function posV2DiagnosticoCompletoERP() {

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var registros = ss.getSheetByName("Registros");
    var entradas = ss.getSheetByName("Entradas");

    if (!registros || !entradas) {
        throw new Error("Hojas ERP no disponibles");
    }

    var filas = registros.getRange(
        3,7,registros.getLastRow()-2,14
    ).getValues();

    var resultado = posV2PrepararCatalogo_(filas);

    var precios = [];
    var duplicados = [];
    var conteo = Object.create(null);

    filas.forEach(function(fila,i){

        var codigo = String(fila[0] || "")
            .trim().toUpperCase();

        if (!codigo) return;

        if (!conteo[codigo]) conteo[codigo]=[];

        conteo[codigo].push(i+3);

        [9,13].forEach(function(col){

            var valor=fila[col];

            if (valor !== "" &&
                valor !== null &&
                posV2PrecioCatalogo_(valor) === null) {

                precios.push({
                    codigo:codigo,
                    fila:i+3,
                    columna:col===9?"P":"T",
                    valor:String(valor).slice(0,80)
                });
            }
        });
    });

    Object.keys(conteo).forEach(function(codigo){

        if(conteo[codigo].length>1){

            duplicados.push({
                codigo:codigo,
                filas:conteo[codigo]
            });
        }
    });

    var stockFilas=entradas.getRange(
        3,8,entradas.getLastRow()-2,15
    ).getValues();

    var codigos=Object.create(null);

    resultado.productos.forEach(function(p){
        codigos[p.code]=true;
    });

    var stockConteo=Object.create(null);
    var stockErrores=[];
    var stockTotal=0;
    var stockValidos=0;

    stockFilas.forEach(function(fila){

        var codigo=String(fila[0] || "")
            .trim().toUpperCase();

        if(codigo){
            stockConteo[codigo]=(stockConteo[codigo]||0)+1;
        }
    });

    stockFilas.forEach(function(fila,i){

        var codigo=String(fila[0] || "")
            .trim().toUpperCase();

        if(!codigo) return;

        var stock=fila[14];

        if(stockConteo[codigo]!==1){
            stockErrores.push({
                codigo:codigo,
                fila:i+3,
                motivo:"Duplicado en Entradas"
            });
            return;
        }

        if(!codigos[codigo]){
            stockErrores.push({
                codigo:codigo,
                fila:i+3,
                motivo:"Sin registro valido"
            });
            return;
        }

        if(stock==="" || stock===null){
            stock=0;
        }

        if(typeof stock!=="number" ||
            !Number.isInteger(stock) ||
            stock<0 || stock>2147483647){

            stockErrores.push({
                codigo:codigo,
                fila:i+3,
                motivo:"Stock V invalido"
            });
            return;
        }

        stockValidos++;
        stockTotal+=stock;
    });

    var resumen={
        productosValidos:resultado.productos.length,
        erroresCatalogo:resultado.errores,
        preciosInvalidos:precios,
        duplicados:duplicados,
        productosSinPrecioNormal:resultado.productos.filter(
            function(p){return p.normal_price===null;}
        ).length,
        productosSinPrecioMayorista:resultado.productos.filter(
            function(p){return p.wholesale_price===null;}
        ).length,
        inventario:{
            registrosValidos:stockValidos,
            unidadesValidas:stockTotal,
            incidencias:stockErrores
        }
    };

    console.log(JSON.stringify(resumen));

    return resumen;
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

    if (ultima < 3) {
        throw new Error("Catalogo vacio");
    }

    var filas = hoja.getRange(
        3, 7, ultima - 2, 14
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

    var propiedades=PropertiesService.getScriptProperties();

    if(propiedades.getProperty(
        "POS_V2_CATALOGO_ACTIVO"
    )!=="true"){

        return {
            ok:false,
            mensaje:"Sincronizacion desactivada"
        };
    }

    var lock=LockService.getScriptLock();
    var ejecucion=Utilities.getUuid();

    if(!lock.tryLock(100)){
        return {ok:false,mensaje:"ERP ocupado"};
    }

    try{

        if(propiedades.getProperty(
            "POS_V2_CATALOGO_EN_CURSO"
        )){
            return {
                ok:false,
                mensaje:"Sincronizacion en curso"
            };
        }

        propiedades.setProperty(
            "POS_V2_CATALOGO_EN_CURSO",ejecucion
        );

    }finally{
        lock.releaseLock();
    }

    try{

        var resultado=posV2LeerCatalogoERP_();

        if(!resultado.productos.length){
            throw new Error("Catalogo vacio");
        }

        var enviados=0;

        for(var i=0;i<resultado.productos.length;i+=100){

            var lote=resultado.productos.slice(i,i+100);

            posV2EnviarERP_({
                accion:"catalogo",
                productos:lote
            });

            enviados+=lote.length;
        }

        var resumen={
            ok:true,
            productos:enviados,
            incidencias:resultado.errores,
            fecha:new Date().toISOString()
        };

        propiedades.setProperty(
            "POS_V2_CATALOGO_ULTIMO_RESULTADO",
            JSON.stringify(resumen)
        );

        console.log(JSON.stringify(resumen));

        return resumen;

    }finally{

        if(propiedades.getProperty(
            "POS_V2_CATALOGO_EN_CURSO"
        )===ejecucion){

            propiedades.deleteProperty(
                "POS_V2_CATALOGO_EN_CURSO"
            );
        }
    }
}
function configurarActualizacionCatalogoPOSV2() {

    var propiedades = PropertiesService.getScriptProperties();

    propiedades.setProperty(
        "POS_V2_CATALOGO_ACTIVO",
        "false"
    );

    ScriptApp.getProjectTriggers().forEach(function(t) {

        if (
            t.getHandlerFunction() ===
            "posV2SincronizarCatalogoERP"
        ) {
            ScriptApp.deleteTrigger(t);
        }

    });

    console.log("OK: Primera carga finalizada");
    console.log("OK: Sincronizacion temporalmente pausada");
    console.log("OK: Catalogo importado conservado");
}
function posV2ActualizarCatalogoControlado(){

    var propiedades = PropertiesService.getScriptProperties();

    propiedades.setProperty(
        "POS_V2_CATALOGO_ACTIVO", "true"
    );

    try {

        var resultado = posV2SincronizarCatalogoERP();

        console.log(JSON.stringify(resultado));

        return resultado;

    } finally {

        propiedades.setProperty(
            "POS_V2_CATALOGO_ACTIVO", "false"
        );

        console.log("Sincronizacion temporalmente pausada");
    }
}