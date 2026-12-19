import {
    obtenerAccesoServidor
} from "../../../pos-v2/server/shared-authentication.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function respuesta(datos,status=200) {
    return Response.json(datos,{
        status,
        headers:{"Cache-Control":"no-store"}
    });
}

export async function POST(request) {

    if (process.env.POS_V2_ENABLED !== "true" && process.env.POS_V2_ACCESS_TEST !== "true") {
        return respuesta({ok:false,mensaje:"POS no habilitado"},503);
    }

    const origen = process.env.POS_V2_ALLOWED_ORIGIN;

    if (!origen || request.headers.get("origin") !== origen) {
        return respuesta({ok:false,mensaje:"Acceso rechazado"},403);
    }

    if (!request.headers.get("content-type")?.includes("application/json")) {
        return respuesta({ok:false},415);
    }

    try {
        const reader = request.body?.getReader();

        if (!reader) return respuesta({ok:false},400);

        let bytes = 0;
        const decoder = new TextDecoder();
        let texto = "";

        while(true) {
            const {done,value} = await reader.read();

            if(done) break;

            bytes += value.byteLength;

            if(bytes > 4096) {
                await reader.cancel();
                return respuesta({ok:false},413);
            }

            texto += decoder.decode(value,{stream:true});
        }

        texto += decoder.decode();

        let datos;

        try {
            datos = JSON.parse(texto);
        } catch {
            return respuesta({ok:false},400);
        }

        if (!datos || typeof datos !== "object" || Array.isArray(datos)) {
            return respuesta({ok:false},400);
        }

        const ip = request.headers.get("x-vercel-forwarded-for")
            ?.split(",")[0]?.trim();

        if (!ip) {
            return respuesta({ok:false,mensaje:"Origen no verificado"},503);
        }

        const resultado = await obtenerAccesoServidor().ingresar({
            password:datos.password,
            caja:datos.caja,
            origen:ip
        });

        if (!resultado.ok) {
            return respuesta({
                ok:false,
                mensaje:resultado.status === 429
                    ? "Demasiados intentos. Espere 15 minutos."
                    : "Acceso no autorizado"
            },resultado.status);
        }

        return respuesta(resultado);

    } catch {
        return respuesta({
            ok:false,
            mensaje:"Servicio de acceso no disponible"
        },503);
    }
}