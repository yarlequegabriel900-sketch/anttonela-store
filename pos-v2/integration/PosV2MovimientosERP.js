function posV2PrepararMovimiento_(id,codigo,tipo,cantidad) {

    id=String(id||"").trim();
    codigo=String(codigo||"").trim().toUpperCase();
    tipo=String(tipo||"").trim().toUpperCase();

    if(!/^[A-Za-z0-9_-]{16,100}$/.test(id)){
        throw new Error("Identificador invalido");
    }

    if(!codigo || codigo.length>80){
        throw new Error("Codigo invalido");
    }

    if([
        "TRANSFER_IN",
        "TRANSFER_OUT",
        "RETURN",
        "ADJUSTMENT"
    ].indexOf(tipo)<0){
        throw new Error("Tipo de movimiento invalido");
    }

    if(typeof cantidad!=="number" ||
       !Number.isInteger(cantidad) ||
       cantidad===0 ||
       Math.abs(cantidad)>2147483647){

        throw new Error("Cantidad invalida");
    }

    if((tipo==="TRANSFER_IN" || tipo==="RETURN") &&
        cantidad<0){

        throw new Error("Entrada negativa");
    }

    if(tipo==="TRANSFER_OUT" && cantidad>0){
        throw new Error("Salida positiva");
    }

    return {
        id:id,
        codigo:codigo,
        tipo:tipo,
        cantidad:cantidad
    };
}

function posV2GuardarMovimientoPendiente_(
    id,codigo,tipo,cantidad
){

    var movimiento=posV2PrepararMovimiento_(
        id,codigo,tipo,cantidad
    );

    var propiedades=PropertiesService.getScriptProperties();

    var clave="POS_V2_MOV_"+movimiento.id;
    var contenido=JSON.stringify(movimiento);
    var lock=LockService.getScriptLock();

    if(!lock.tryLock(1000)){
        throw new Error("ERP ocupado");
    }

    try{

        var existente=propiedades.getProperty(clave);

        if(existente && existente!==contenido){
            throw new Error("Identificador reutilizado");
        }

        if(!existente){
            propiedades.setProperty(clave,contenido);
        }

        return {
            ok:true,
            id:movimiento.id,
            duplicado:!!existente
        };

    }finally{
        lock.releaseLock();
    }
}

function posV2ProcesarMovimientosPendientes(){

    var propiedades=PropertiesService.getScriptProperties();

    if(propiedades.getProperty(
        "POS_V2_MOVIMIENTOS_ACTIVOS"
    )!=="true"){

        return {
            ok:false,
            mensaje:"Movimientos desactivados"
        };
    }

    var inicio=Date.now();
    var datos=propiedades.getProperties();

    var claves=Object.keys(datos).filter(function(k){
        return k.indexOf("POS_V2_MOV_")===0;
    });

    var procesados=0;
    var errores=[];

    for(var i=0;i<claves.length;i++){

        if(procesados>=30 ||
           Date.now()-inicio>45000){
            break;
        }

        var clave=claves[i];

        try{

            var m=JSON.parse(datos[clave]);

            var r=posV2EnviarMovimientoERP_(m);

            if(!r || r.ok!==true){
                throw new Error("Movimiento no confirmado");
            }

            propiedades.deleteProperty(clave);

            procesados++;

        }catch(error){

            errores.push({
                id:clave,
                mensaje:String(error.message||error)
            });

            break;
        }
    }

    var resultado={
        ok:errores.length===0,
        procesados:procesados,
        errores:errores
    };

    console.log(JSON.stringify(resultado));

    return resultado;
}

function posV2DiagnosticoMovimientosPendientes(){

    var propiedades=PropertiesService.getScriptProperties();

    var claves=Object.keys(
        propiedades.getProperties()
    ).filter(function(k){
        return k.indexOf("POS_V2_MOV_")===0;
    });

    return {
        activos:propiedades.getProperty(
            "POS_V2_MOVIMIENTOS_ACTIVOS"
        )==="true",
        pendientes:claves.length
    };
}

function posV2EnviarMovimientoERP_(movimiento){

    var m=posV2PrepararMovimiento_(
        movimiento.id,
        movimiento.codigo,
        movimiento.tipo,
        movimiento.cantidad
    );

    return posV2EnviarERP_({
        accion:"movimiento",
        event_id:m.id,
        code:m.codigo,
        type:m.tipo,
        quantity:m.cantidad
    });
}
