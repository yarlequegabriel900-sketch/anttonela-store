import { tienePermisoPOS } from "./access-policy.mjs";
export function crearControladorHTTP({
    servicio,
    autenticar,
    origenPermitido,
    habilitado = false
}) {

    const acciones = new Set([
        "catalogo",
        "catalogo/listar",
        "confirmar",
        "operacion",
        "historial",
        "mis-tickets/listar",
        "mis-tickets/reimprimir",
        "reimpresion",
        "espera/guardar",
        "espera/listar",
        "espera/recuperar",
        "espera/eliminar"
    ]);

    function responder(datos,status=200) {
        return new Response(JSON.stringify(datos),{
            status,
            headers:{
                "Content-Type":"application/json",
                "Cache-Control":"no-store"
            }
        });
    }

    return async function manejar(request,accion) {

        if (!habilitado) {
            return responder({
                ok:false,
                mensaje:"POS V2 no habilitado"
            },503);
        }

        if (request.method !== "POST") {
            return responder({ok:false},405);
        }

        if (!origenPermitido ||
            request.headers.get("origin") !== origenPermitido) {
            return responder({
                ok:false,
                mensaje:"Origen no autorizado"
            },403);
        }

        if (!acciones.has(accion)) {
            return responder({ok:false},404);
        }

        if (!request.headers.get("content-type")
            ?.toLowerCase().startsWith("application/json")) {
            return responder({ok:false},415);
        }

        try {

            const usuario = await autenticar(request);

            if (!usuario ||
                !["CAJERO","ADMIN"].includes(usuario.rol)) {

                return responder({
                    ok:false,
                    codigo:"SESION_INVALIDA",
                    mensaje:"Acceso no autorizado"
                },401);
            }

            const limite = 262144;
            const lector = request.body?.getReader();

            if (!lector) {
                return responder({ok:false},400);
            }

            let bytes = 0;
            const partes = [];

            while (true) {
                const {done,value} = await lector.read();

                if (done) break;

                bytes += value.byteLength;

                if (bytes > limite) {
                    await lector.cancel();
                    return responder({ok:false},413);
                }

                partes.push(value);
            }

            const cuerpo = new Uint8Array(bytes);
            let posicion = 0;

            for (const parte of partes) {
                cuerpo.set(parte,posicion);
                posicion += parte.byteLength;
            }

            let datos;

            try {
                datos = JSON.parse(
                    new TextDecoder().decode(cuerpo)
                );
            } catch {
                return responder({ok:false},400);
            }

            if (!datos || typeof datos !== "object" ||
                Array.isArray(datos)) {
                return responder({ok:false},400);
            }

            const ticketsCaja = [
                "mis-tickets/listar",
                "mis-tickets/reimprimir"
            ].includes(accion);

            const historialGeneral = [
                "historial",
                "reimpresion"
            ].includes(accion);

            const permitido = ticketsCaja
                ? usuario.rol === "CAJERO"
                : tienePermisoPOS(usuario,accion);

            if (
                !permitido ||
                (historialGeneral && usuario.rol !== "ADMIN")
            ) {
                return new Response(JSON.stringify({ok:false,mensaje:"Acceso restringido al administrador"}), {
                    status:403,
                    headers:{"Content-Type":"application/json","Cache-Control":"no-store"}
                });
            }
            const resultado = await servicio.ejecutar(
                accion,datos,usuario
            );

            return responder(resultado,
                accion === "operacion" && resultado?.codigo === "OPERACION_NO_ENCONTRADA" ? 404 : 200
            );

        } catch(error) {
            // Only explicit SQL business exceptions are definitive. No raw database errors to clients.
            const mensajesValidos = new Set([
                "Operacion o vendedor invalido","Formato invalido","Venta incompleta",
                "Producto o precio invalido","Pago invalido","El total debe ser mayor a cero",
                "Los pagos digitales superan el total","Pago insuficiente",
                "Vuelto superior al efectivo recibido","Nombre del cliente demasiado largo",
                "Registra un solo documento por cliente","DNI invalido","Carne de extranjeria invalido",
                "Datos de producto invalidos","Cantidad invalida","Formato de pago invalido"
            ]);
            if (accion === "confirmar" && error.code === "P0001" &&
                (mensajesValidos.has(error.message) || /^(Producto inexistente|Inventario inexistente): /.test(error.message))) {
                const mensaje=mensajesValidos.has(error.message)?error.message:"Producto o inventario no disponible. Revise el codigo." ;
                return responder({ok:false,codigo:"VENTA_RECHAZADA",mensaje},422);
            }
            console.error(
                "POS V2:",
                accion,
                error.code || "ERROR"
            );

            return responder({
                ok:false,
                mensaje:"Operacion no completada. Verifique su estado antes de repetir."
            },500);
        }
    };
}
