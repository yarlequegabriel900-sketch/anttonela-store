// POS_ESTABILIDAD_401_V1
export function crearTransporteCaja({tokenActual, reautenticar, activo, fetchImpl=globalThis.fetch}) {
    async function solicitar(url,opciones,token) {
        if (!activo() || !token) throw new Error("Sesion cerrada");
        const headers = new Headers(opciones.headers);
        headers.set("Authorization","Bearer "+token);
        const controller = new AbortController();
        const timer = setTimeout(()=>controller.abort(),35000);
        try {
            return await fetchImpl(url,{...opciones,headers,cache:"no-store",signal:controller.signal});
        } finally { clearTimeout(timer); }
    }
    return async function(url,opciones={}) {
        const anterior=tokenActual();
        const r=await solicitar(url,opciones,anterior);
        if(r.status!==401 || !activo()) return r;
        let datos;
        try { datos=await r.clone().json(); } catch { return r; }
        // A confirmed pre-processing authentication rejection is the only automatic retry.
        if(datos.codigo!=="SESION_INVALIDA" && datos.mensaje!=="Acceso no autorizado") return r;
        const renovado=tokenActual()!==anterior || await reautenticar();
        if(!renovado || !activo()) return r;
        return solicitar(url,opciones,tokenActual());
    };
}
