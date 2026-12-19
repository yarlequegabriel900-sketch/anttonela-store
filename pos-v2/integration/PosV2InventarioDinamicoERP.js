function posV2ActualizarInventarioDinamico(){

    var propiedades = PropertiesService.getScriptProperties();

    if(propiedades.getProperty(
        "POS_V2_INVENTARIO_DINAMICO"
    ) !== "true"){
        return {ok:false,motivo:"DESACTIVADO"};
    }

    var lock = LockService.getScriptLock();

    if(!lock.tryLock(100)){
        return {ok:false,motivo:"ERP_OCUPADO"};
    }

    var captura;

    try{

        var ss = SpreadsheetApp.getActiveSpreadsheet();
        var hoja = ss.getSheetByName("Entradas");

        var catalogo = posV2LeerCatalogoERP_();

        if(catalogo.errores.length){
            throw new Error("Catalogo con incidencias");
        }

        var fecha = new Date().toISOString();

        var filas = hoja.getRange(
            3,8,hoja.getLastRow()-2,15
        ).getValues();

        var resultado = posV2PrepararInventario_(
            filas,
            catalogo.productos
        );

        var errores = resultado.errores.filter(function(e){
            return e !== "A0999: ausente en Registros";
        });

        if(errores.length){
            throw new Error(JSON.stringify(errores));
        }

        if(resultado.advertencias.length){
            throw new Error(
                JSON.stringify(resultado.advertencias)
            );
        }

        if(resultado.inventario.length !==
           catalogo.productos.length){
            throw new Error("Captura incompleta");
        }

        captura = {
            accion:"inventario_provisional",
            captured_at:fecha,
            inventario:resultado.inventario
        };

    }finally{
        lock.releaseLock();
    }

    var respuesta = posV2EnviarERP_(captura);

    propiedades.setProperty(
        "POS_V2_INVENTARIO_ULTIMO_RESULTADO",
        JSON.stringify(respuesta)
    );

    console.log(JSON.stringify(respuesta));

    return respuesta;
}

function posV2ActivarInventarioDinamico(){

    var propiedades = PropertiesService.getScriptProperties();

    propiedades.setProperty(
        "POS_V2_INVENTARIO_DINAMICO","true"
    );

    try{

        var resultado = posV2ActualizarInventarioDinamico();

        if(!resultado || resultado.ok !== true){
            throw new Error("Primera captura no completada");
        }

        ScriptApp.getProjectTriggers().forEach(function(t){

            if(t.getHandlerFunction() ===
               "posV2ActualizarInventarioDinamico"){
                ScriptApp.deleteTrigger(t);
            }
        });

        ScriptApp.newTrigger(
            "posV2ActualizarInventarioDinamico"
        ).timeBased().everyMinutes(1).create();

        console.log("INVENTARIO DINAMICO ACTIVADO");

        return resultado;

    }catch(e){

        propiedades.setProperty(
            "POS_V2_INVENTARIO_DINAMICO","false"
        );

        throw e;
    }
}

function posV2DesactivarInventarioDinamico(){

    PropertiesService.getScriptProperties().setProperty(
        "POS_V2_INVENTARIO_DINAMICO","false"
    );

    ScriptApp.getProjectTriggers().forEach(function(t){

        if(t.getHandlerFunction() ===
           "posV2ActualizarInventarioDinamico"){
            ScriptApp.deleteTrigger(t);
        }
    });

    console.log("INVENTARIO DINAMICO DESACTIVADO");
}