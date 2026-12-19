const accionesCaja = new Set([
    "catalogo",
        "catalogo/listar",
    "confirmar",
    "operacion",
    "espera/guardar",
    "espera/listar",
    "espera/recuperar",
    "espera/eliminar"
]);

const accionesAdmin = new Set([
    ...accionesCaja,
    "historial",
    "reimpresion"
]);

export function tienePermisoPOS(usuario, accion) {
    if (!usuario?.id || !usuario?.vendedor) {
        return false;
    }

    if (usuario.rol === "ADMIN") {
        return accionesAdmin.has(accion);
    }

    if (usuario.rol === "CAJERO") {
        return accionesCaja.has(accion);
    }

    return false;
}