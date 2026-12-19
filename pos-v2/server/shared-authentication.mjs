import {createHmac} from "node:crypto";

import {
    crearAutenticacionCaja
} from "./cashier-auth.mjs";

import {
    autenticarPOS
} from "./authentication.mjs";

import {
    obtenerBasePOS
} from "./database.mjs";

export function crearAccesoServidor({
    db,
    autenticarAdmin = autenticarPOS,
    hash,
    secreto,
    habilitado = false
}) {

    const cajas = crearAutenticacionCaja({
        hash,
        secreto,
        habilitado,

        limitador:async origen=>{
            if (
                typeof origen !== "string" ||
                !origen ||
                origen.length > 128
            ) return false;

            const identificador = createHmac(
                "sha256",secreto
            ).update(origen).digest("hex");

            const r = await db.query(
                "SELECT pos_v2.allow_login_attempt($1) AS permitido",
                [identificador]
            );

            return r.rows[0]?.permitido === true;
        }
    });

    return {
        ingresar:datos=>cajas.ingresar(datos),

        async autenticar(request) {
            if (!habilitado) return null;

            const authorization =
                request.headers.get("authorization") || "";

            if (!authorization.startsWith("Bearer ")) {
                return null;
            }

            const token = authorization.slice(7);

            const cajero = cajas.autenticar(token);

            if (cajero) return cajero;

            const admin = await autenticarAdmin(request);

            return admin?.rol === "ADMIN" ? admin : null;
        }
    };
}

export function obtenerAccesoServidor() {
    return crearAccesoServidor({
        db:obtenerBasePOS(),
        hash:process.env.POS_V2_CASHIER_PASSWORD_HASH,
        secreto:process.env.POS_V2_SESSION_SECRET,
        habilitado:process.env.POS_V2_ENABLED === "true" || process.env.POS_V2_ACCESS_TEST === "true"
    });
}

export async function autenticarAccesoPOS(request) {
    if (process.env.POS_V2_ENABLED !== "true") {
        return null;
    }

    return obtenerAccesoServidor().autenticar(request);
}