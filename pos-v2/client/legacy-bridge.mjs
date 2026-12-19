export function crearPuenteCajaOriginal(cliente) {

    const operaciones = {

        pagoTiendaTMV1: datos =>
            cliente.confirmarVenta(datos),

        consultarOperacionPOSV2: id =>
            cliente.consultarOperacion(id),

        obtenerReimpresionPOSV2: id =>
            cliente.obtenerReimpresion(id),

        buscarProductoPOSV2: codigo =>
            cliente.buscarProducto(codigo),

        listarCarritosEnEsperaTiendaV1: () =>
            cliente.listarEspera(),

        obtenerCarritoEnEsperaTiendaV1: id =>
            cliente.recuperarEspera(id),

        eliminarCarritoEnEsperaTiendaV1: (id,version) =>
            cliente.eliminarEspera(id,version),

        guardarCarritoPOSV2: datos =>
            cliente.guardarEspera(datos),

        consultarHistorialPOSV2: filtros =>
            cliente.consultarHistorial(filtros)
    };

    function construir(estado={}) {

        return new Proxy({},{

            get(_,nombre) {

                if (nombre === "withSuccessHandler") {
                    return fn => construir({
                        ...estado,
                        success:fn
                    });
                }

                if (nombre === "withFailureHandler") {
                    return fn => construir({
                        ...estado,
                        failure:fn
                    });
                }

                if (nombre === "withUserObject") {
                    return objeto => construir({
                        ...estado,
                        objeto
                    });
                }

                if (typeof nombre !== "string" ||
                    nombre === "then") {
                    return undefined;
                }

                return (...args) => {

                    Promise.resolve().then(()=>{

                        if (!Object.hasOwn(
                            operaciones,nombre
                        )) {
                            throw new Error(
                                "Funcion pendiente de migrar: "+
                                nombre
                            );
                        }

                        return operaciones[nombre](...args);

                    }).then(

                        resultado => {
                            estado.success?.(
                                resultado,estado.objeto
                            );
                        },

                        error => {
                            if (estado.failure) {
                                estado.failure(
                                    error,estado.objeto
                                );
                            } else {
                                console.error(
                                    "POS V2:",error.message
                                );
                            }
                        }

                    );
                };
            }
        });
    }

    return {
        get run() {
            return construir();
        }
    };
}
