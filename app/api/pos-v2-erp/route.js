import {obtenerBasePOS} from "../../../pos-v2/server/database.mjs";

import {
    validarCredencialERP,
    crearServicioERP
} from "../../../pos-v2/server/erp-sync.mjs";

export const runtime="nodejs";
export const dynamic="force-dynamic";

function responder(datos,status=200){
    return Response.json(datos,{
        status,
        headers:{"Cache-Control":"no-store"}
    });
}

export async function POST(request){

    const auth=request.headers.get("authorization") || "";

    const token=auth.startsWith("Bearer ")
        ? auth.slice(7)
        : "";

    if(!validarCredencialERP(
        token,
        process.env.POS_V2_ERP_SECRET
    )){
        return responder({ok:false,mensaje:"No autorizado"},401);
    }

    if(!(request.headers.get("content-type") || "")
        .includes("application/json")){
        return responder({ok:false,mensaje:"Formato invalido"},415);
    }

    let datos;

    try{
        const lector=request.body?.getReader();

        if(!lector){
            return responder({ok:false},400);
        }

        const partes=[];
        let total=0;

        while(true){
            const {done,value}=await lector.read();

            if(done) break;

            total+=value.byteLength;

            if(total>262144){
                await lector.cancel();
                return responder({ok:false,mensaje:"Lote excesivo"},413);
            }

            partes.push(Buffer.from(value));
        }

        datos=JSON.parse(
            Buffer.concat(partes).toString("utf8")
        );

    }catch{
        return responder({ok:false,mensaje:"JSON invalido"},400);
    }

    if(!datos || typeof datos!=="object" || Array.isArray(datos)){
        return responder({ok:false},400);
    }

    if(datos.accion!=="diagnostico" &&
       process.env.POS_V2_ERP_SYNC_ENABLED!=="true"){
        return responder({
            ok:false,
            mensaje:"Sincronizacion deshabilitada"
        },503);
    }

    try{
        const servicio=crearServicioERP(obtenerBasePOS());

        return responder(await servicio.ejecutar(datos));

    }catch(e){
        console.error("POS ERP:",e.code || "ERROR");

        return responder({
            ok:false,
            mensaje:"Operacion no completada"
        },500);
    }
}