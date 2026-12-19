import { crearControladorHTTP } from "../../../../pos-v2/server/http-handler.mjs";
import { crearServicioPOS } from "../../../../pos-v2/server/pos-service.mjs";
import { obtenerBasePOS } from "../../../../pos-v2/server/database.mjs";
import { autenticarAccesoPOS, obtenerAccesoServidor } from "../../../../pos-v2/server/shared-authentication.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request,{params}) {

    const {accion} = await params;

const ruta = accion.join("/");
const soloLectura = [
    "catalogo",
    "catalogo/listar"
].includes(ruta);

const pilotoLectura =
    soloLectura &&
    process.env.POS_V2_ACCESS_TEST === "true";

    const manejar = crearControladorHTTP({

        habilitado:
            process.env.POS_V2_ENABLED === "true" || pilotoLectura,

        origenPermitido:
            process.env.POS_V2_ALLOWED_ORIGIN,

        autenticar: pilotoLectura ? (request => obtenerAccesoServidor().autenticar(request)) : autenticarAccesoPOS,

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
