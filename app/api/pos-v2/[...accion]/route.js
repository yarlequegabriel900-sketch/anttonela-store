import { crearControladorHTTP } from "../../../../pos-v2/server/http-handler.mjs";
import { crearServicioPOS } from "../../../../pos-v2/server/pos-service.mjs";
import { obtenerBasePOS } from "../../../../pos-v2/server/database.mjs";
import { autenticarAccesoPOS } from "../../../../pos-v2/server/shared-authentication.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request,{params}) {

    const {accion} = await params;

    const manejar = crearControladorHTTP({

        habilitado:
            process.env.POS_V2_ENABLED === "true",

        origenPermitido:
            process.env.POS_V2_ALLOWED_ORIGIN,

        autenticar:autenticarAccesoPOS,

        servicio:{
            async ejecutar(accion,datos,usuario) {

                const db = obtenerBasePOS();
                const servicio = crearServicioPOS(db);

                return servicio.ejecutar(
                    accion,datos,usuario
                );
            }
        }
    });

    return manejar(request,accion.join("/"));
}
