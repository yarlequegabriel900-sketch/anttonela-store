const rechazo=(mensaje)=>({ok:false,codigo:"CENTRAL_RECHAZADA",mensaje});
const reglas=new Set([
    "Datos de caja central invalidos","Importe o identificador invalido","Registre primero el fondo inicial",
    "Ya existe una apertura para esta fecha","Movimiento invalido","Identificador de movimiento reutilizado",
    "La caja de esta fecha ya esta cerrada","Reporte incompleto; no se puede cerrar","Existen pagos no conciliados; no se puede cerrar",
    "Datos de cierre invalidos","Las ventas o movimientos cambiaron; actualice antes de cerrar"
]);
export async function ejecutarCajaCentral(db,datos,usuario) {
    if(usuario?.rol!=="ADMIN" || typeof usuario.vendedor!=="string" || !usuario.vendedor.trim())
        return rechazo("Caja central exclusiva del administrador");
    const fecha=datos?.desde, accion=datos?.accionCentral;
    if(typeof fecha!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
       Number.isNaN(Date.parse(fecha)) || new Date(fecha).toISOString().slice(0,10)!==fecha ||
       fecha!==datos.hasta || !["leer","abrir","movimiento","cerrar"].includes(accion))
        return rechazo("Seleccione una fecha y una operacion validas");
    try {
        const r=await db.query(
            "SELECT pos_v2.central_cash_action_v1($1::date,$2,$3,$4::jsonb) AS r",
            [fecha,usuario.vendedor.trim(),accion,JSON.stringify(datos.datosCentral||{})]
        );
        if(!r.rows[0]?.r?.ok) throw new Error("Caja central sin respuesta valida");
        return r.rows[0].r;
    } catch(e) {
        if(e.code==="P0001" && reglas.has(e.message)) return rechazo(e.message);
        throw e;
    }
}
