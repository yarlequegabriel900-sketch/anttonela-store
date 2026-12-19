export function crearControlEspera(api) {

    let ocupado = false;

    async function ejecutar(fn) {
        if (ocupado) {
            throw new Error("Operacion en proceso");
        }

        ocupado = true;

        try {
            return await fn();
        } finally {
            ocupado = false;
        }
    }

    return {

        guardar(estado) {
            return ejecutar(async () => {

                if (!estado.productos?.length) {
                    throw new Error("Carrito vacio");
                }

                if (estado.venta || estado.incierto) {
                    throw new Error("Operacion no disponible");
                }

                const id = estado.idOperacion ||
                    crypto.randomUUID();

                return api.guardarEspera({
                    idOperacion: id,
                    etiqueta: estado.cliente || "CLIENTE GENERAL",
                    version: estado.version || 0,
                    datos: {
                        productos: estado.productos,
                        cliente: estado.cliente || "",
                        documento: estado.documento || "",
                        tipo: estado.tipo || "DNI",
                        pagos: estado.pagos || {}
                    }
                });
            });
        },

        listar() {
            return ejecutar(() => api.listarEspera());
        },

        recuperar(id) {
            return ejecutar(async () => {

                const r = await api.recuperarEspera(id);

                if (!r?.datos || !Array.isArray(r.datos.productos)) {
                    throw new Error("Carrito no disponible");
                }

                return {
                    ...r.datos,
                    idOperacion: r.idOperacion,
                    idBorrador: r.idBorrador,
                    version: r.version
                };
            });
        },

        eliminar(id, version) {
            return ejecutar(() =>
                api.eliminarEspera(id, version)
            );
        }
    };
}
