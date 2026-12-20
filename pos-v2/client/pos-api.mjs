export function crearClientePOS({
    baseUrl = "",
    fetchImpl = globalThis.fetch
} = {}) {

    async function solicitar(ruta, datos) {
        const respuesta = await fetchImpl(baseUrl + ruta, {
            method: "POST",
            credentials: "same-origin",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(datos),
            cache: "no-store"
        });

        const resultado = await respuesta.json();

        if (!respuesta.ok || resultado.ok === false) {
            const error = new Error(
                resultado.mensaje ||
                resultado.error ||
                "No se pudo completar la operacion"
            );
            error.status = respuesta.status;
            error.codigo = resultado.codigo || null;
            throw error;
        }

        return resultado;
    }

    return {
        obtenerTokenRealtime() {
            return solicitar("/api/pos-v2-realtime",{});
        },

        listarCatalogo() {
            return solicitar("/api/pos-v2/catalogo/listar",{});
        },

        buscarProducto(codigo) {
            return solicitar("/api/pos-v2/catalogo", {
                codigo
            });
        },

        confirmarVenta(datos) {
            return solicitar("/api/pos-v2/confirmar", datos);
        },

        consultarOperacion(idOperacion) {
            return solicitar("/api/pos-v2/operacion", {
                idOperacion
            });
        },

        consultarHistorial(filtros) {
            return solicitar("/api/pos-v2/historial", filtros);
        },

        obtenerReimpresion(idOperacion) {
            return solicitar("/api/pos-v2/reimpresion", {
                idOperacion
            });
        },

        listarMisTickets(fecha,offset=0) {
            return solicitar(
                "/api/pos-v2/mis-tickets/listar",
                {fecha,offset}
            );
        },

        reimprimirMiTicket(idOperacion) {
            return solicitar(
                "/api/pos-v2/mis-tickets/reimprimir",
                {idOperacion}
            );
        },

        guardarEspera(datos) {
            return solicitar("/api/pos-v2/espera/guardar", datos);
        },

        listarEspera() {
            return solicitar("/api/pos-v2/espera/listar", {});
        },

        recuperarEspera(idBorrador) {
            return solicitar("/api/pos-v2/espera/recuperar", {
                idBorrador
            });
        },

        eliminarEspera(idBorrador, version) {
            return solicitar("/api/pos-v2/espera/eliminar", {
                idBorrador,
                version
            });
        }
    };
}
