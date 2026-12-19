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

                const resultado = await servicio.ejecutar(
                    accion,datos,usuario
                );

                if (
                    process.env.POS_V2_ENABLED !== "true" &&
                    pilotoLectura
                ) {
                    const consulta = await db.query(
                        "SELECT codigo,stock FROM pos_v2.stock_visible_piloto()"
                    );

                    if (!consulta.rows.length) {
                        throw new Error("Inventario provisional no disponible");
                    }

                    const normalizar = valor =>
                        String(valor ?? "").trim().toUpperCase();

                    const vistos = new Set();
                    const stocks = new Map(
                        consulta.rows.map(p=>{
                            const codigo = normalizar(p.codigo);
                            const stock = p.stock === null ||
                                p.stock === undefined ||
                                String(p.stock).trim() === ""
                                ? null : Number(p.stock);

                            if (!codigo || vistos.has(codigo)) {
                                throw new Error("Codigo de stock invalido");
                            }

                            vistos.add(codigo);
                            return [
                                codigo,
                                Number.isSafeInteger(stock) && stock >= 0
                                    ? stock : null
                            ];
                        })
                    );

                    const actualizar = p => ({
                        ...p,
                        stock:stocks.get(normalizar(p.codigo)) ?? null
                    });

                    if (Array.isArray(resultado.productos)) {
                        resultado.productos =
                            resultado.productos.map(actualizar);
                    }

                    if (resultado.producto) {
                        resultado.producto =
                            actualizar(resultado.producto);
                    }
                }

                return resultado;
            }
        }
    });

    return manejar(request,accion.join("/"));
}
