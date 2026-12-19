import {createHmac,randomUUID} from "node:crypto";
import {obtenerAccesoServidor} from "../../../pos-v2/server/shared-authentication.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
    const responder = (datos,status=200) =>
        Response.json(datos,{
            status,
            headers:{"Cache-Control":"no-store"}
        });

    try {
        if (
            process.env.POS_V2_ENABLED !== "true" &&
            process.env.POS_V2_ACCESS_TEST !== "true"
        ) return responder({ok:false},503);

        if (
            request.headers.get("origin") !==
            process.env.POS_V2_ALLOWED_ORIGIN
        ) return responder({ok:false},403);

        const usuario = await obtenerAccesoServidor().autenticar(request);

        if (!usuario || usuario.rol !== "CAJERO") {
            return responder({ok:false},401);
        }

        const secreto = process.env.POS_V2_REALTIME_JWT_SECRET;
        const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
                    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

        if (!secreto || !url || !key) {
            return responder({ok:false},503);
        }

        const ahora = Math.floor(Date.now()/1000);
        const codificar = valor =>
            Buffer.from(JSON.stringify(valor)).toString("base64url");

        const header = codificar({alg:"HS256",typ:"JWT"});
        const payload = codificar({
            sub:randomUUID(),
            role:"authenticated",
            aud:"authenticated",
            iat:ahora,
            exp:ahora+300,
            pos_v2_realtime:true
        });

        const firma = createHmac("sha256",secreto)
            .update(header+"."+payload)
            .digest("base64url");

        return responder({
            ok:true,
            token:header+"."+payload+"."+firma,
            url,
            key
        });

    } catch {
        return responder({ok:false,mensaje:"Realtime no disponible"},500);
    }
}