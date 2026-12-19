function posV2ClasificarMovimientoERP_(fila){

    var normalizar=function(v){
        return String(v||"")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g,"")
            .trim()
            .toUpperCase();
    };

    var codigo=normalizar(fila[1]);
    var tipo=normalizar(fila[3]);
    var origen=normalizar(fila[4]);
    var destino=normalizar(fila[5]);

    if(tipo!=="TRANSFERENCIA"){
        return null;
    }

    if(origen!=="TIENDA" && destino!=="TIENDA"){
        return null;
    }

    var cantidad=fila[6];

    if(!codigo ||
       typeof cantidad!=="number" ||
       !Number.isInteger(cantidad) ||
       cantidad<=0 ||
       cantidad>2147483647 ||
       origen===destino){

        throw new Error("Movimiento inconsistente");
    }

    if(origen==="ALMACEN" && destino==="TIENDA"){
        return {
            codigo:codigo,
            tipo:"TRANSFER_IN",
            cantidad:cantidad
        };
    }

    if(origen==="TIENDA" && destino==="ALMACEN"){
        return {
            codigo:codigo,
            tipo:"TRANSFER_OUT",
            cantidad:-cantidad
        };
    }

    throw new Error("Transferencia no reconocida");
}

function posV2AuditarRegistroMovimientosERP(){

    var ss=SpreadsheetApp.getActiveSpreadsheet();

    var hoja=ss.getSheetByName("MOVIMIENTOS STOCK");

    if(!hoja){
        throw new Error("Hoja de movimientos no encontrada");
    }

    var ultima=hoja.getLastRow();

    var resultado={
        ok:true,
        filas:ultima,
        entradasTienda:0,
        salidasTienda:0,
        unidadesEntrada:0,
        unidadesSalida:0,
        otros:0,
        incidencias:[]
    };

    if(ultima<2){
        return resultado;
    }

    var filas=hoja.getRange(2,1,ultima-1,8).getValues();

    filas.forEach(function(fila,i){

        try{

            var m=posV2ClasificarMovimientoERP_(fila);

            if(!m){
                resultado.otros++;
                return;
            }

            if(m.tipo==="TRANSFER_IN"){
                resultado.entradasTienda++;
                resultado.unidadesEntrada+=m.cantidad;
            }

            if(m.tipo==="TRANSFER_OUT"){
                resultado.salidasTienda++;
                resultado.unidadesSalida+=Math.abs(m.cantidad);
            }

        }catch(error){

            resultado.incidencias.push({
                fila:i+2,
                codigo:String(fila[1]||""),
                mensaje:error.message
            });
        }
    });

    resultado.ok=resultado.incidencias.length===0;

    console.log(JSON.stringify(resultado));

    return resultado;
}