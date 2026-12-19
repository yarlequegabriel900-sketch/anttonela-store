import {
    verificarPassword,
    crearSesionCaja,
    verificarSesionCaja
} from "./shared-access.mjs";

export function crearAutenticacionCaja({
    hash,
    secreto,
    habilitado = false,
    limitador
} = {}) {

    return {
        async ingresar({password, caja, origen} = {}) {

            if (!habilitado) {
                return {ok:false,status:503};
            }

            if (
                typeof password !== "string" ||
                password.length > 128 ||
                !/^CAJA-[123]$/.test(caja)
            ) {
                return {ok:false,status:400};
            }

            if (typeof limitador !== "function") {
                return {ok:false,status:503};
            }

            const permitido = await limitador(origen);

            if (!permitido) {
                return {ok:false,status:429};
            }

            if (!await verificarPassword(password,hash)) {
                return {ok:false,status:401};
            }

            return {
                ok:true,
                token:crearSesionCaja(caja,secreto),
                usuario:{
                    id:caja,
                    vendedor:caja,
                    rol:"CAJERO"
                }
            };
        },

        autenticar(token) {

            if (!habilitado) return null;

            const sesion = verificarSesionCaja(token,secreto);

            if (!sesion) return null;

            return {
                id:sesion.vendedor,
                vendedor:sesion.vendedor,
                rol:"CAJERO"
            };
        }
    };
}
