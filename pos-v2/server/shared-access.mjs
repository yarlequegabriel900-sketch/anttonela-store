import {
    randomBytes,
    scrypt,
    timingSafeEqual,
    createHmac
} from "node:crypto";

import { promisify } from "node:util";

const derivar = promisify(scrypt);

export async function generarHash(password) {
    if (
        typeof password !== "string" ||
        password.length < 12 ||
        password.length > 128
    ) {
        throw new Error("Use entre 12 y 128 caracteres");
    }

    const salt = randomBytes(32).toString("hex");
    const hash = await derivar(password, salt, 64);

    return salt + ":" + hash.toString("hex");
}

export async function verificarPassword(password, guardado) {
    if (
        typeof password !== "string" ||
        password.length > 128 ||
        typeof guardado !== "string" ||
        !/^[a-f0-9]{64}:[a-f0-9]{128}$/.test(guardado)
    ) return false;

    const [salt, hash] = guardado.split(":");
    const actual = await derivar(password, salt, 64);
    const esperado = Buffer.from(hash, "hex");

    return timingSafeEqual(actual, esperado);
}

function firmar(datos, secreto) {
    if (
        typeof secreto !== "string" ||
        secreto.length < 64
    ) {
        throw new Error("Secreto de sesion no configurado");
    }

    return createHmac("sha256", secreto)
        .update(datos)
        .digest("base64url");
}

export function crearSesionCaja(caja, secreto) {
    if (!/^CAJA-[123]$/.test(caja)) {
        throw new Error("Caja invalida");
    }

    const datos = Buffer.from(JSON.stringify({
        tipo: "POS_CAJA",
        rol: "CAJERO",
        vendedor: caja,
        exp: Date.now() + 8 * 60 * 60 * 1000,
        nonce: randomBytes(16).toString("hex")
    })).toString("base64url");

    return datos + "." + firmar(datos, secreto);
}

export function verificarSesionCaja(token, secreto) {
    try {
        if (
            typeof token !== "string" ||
            token.length > 2048
        ) return null;

        const partes = token.split(".");

        if (partes.length !== 2) return null;

        const [datos, firma] = partes;

        const actual = Buffer.from(firma);
        const esperada = Buffer.from(firmar(datos, secreto));

        if (
            actual.length !== esperada.length ||
            !timingSafeEqual(actual, esperada)
        ) return null;

        const sesion = JSON.parse(
            Buffer.from(datos, "base64url").toString()
        );

        if (
            sesion.tipo !== "POS_CAJA" ||
            sesion.rol !== "CAJERO" ||
            !/^CAJA-[123]$/.test(sesion.vendedor) ||
            !Number.isFinite(sesion.exp) ||
            sesion.exp <= Date.now()
        ) return null;

        return sesion;
    } catch {
        return null;
    }
}
