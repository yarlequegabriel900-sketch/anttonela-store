import {createClient} from "@supabase/supabase-js";

export function conectarInventarioRealtime(api,actualizar,estado) {
    let activo = true;
    let supabase;
    let canal;
    let renovacion;
    let reintento;
    let debounce;
    let conectando = false;
    let conectado = false;

    function cambio() {
        if (!activo) return;
        clearTimeout(debounce);
        debounce = setTimeout(()=>{
            if (activo) actualizar();
        },150);
    }

    function recuperar() {
        if (!activo || reintento) return;
        conectado = false;
        estado("Realtime: reconectando");
        reintento = setTimeout(()=>{
            reintento = null;
            conectar();
        },3000);
    }

    async function renovar() {
        try {
            const r = await api.obtenerTokenRealtime();
            if (!activo) return;
            await supabase.realtime.setAuth(r.token);
        } catch {
            recuperar();
        }
    }

    async function conectar() {
        if (!activo || conectando) return;
        conectando = true;

        try {
            const r = await api.obtenerTokenRealtime();
            if (!activo) return;

            clearInterval(renovacion);

            if (supabase && canal) {
                await supabase.removeChannel(canal);
            }

            if (!activo) return;

            supabase = createClient(r.url,r.key,{
                auth:{
                    persistSession:false,
                    autoRefreshToken:false,
                    detectSessionInUrl:false
                }
            });

            await supabase.realtime.setAuth(r.token);

            if (!activo) return;

            canal = supabase.channel("anttonela-pos-inventario",{
                config:{private:true}
            });

            canal.on("broadcast",{
                event:"stock_actualizado"
            },cambio);

            canal.subscribe(status=>{
                if (!activo) return;

                if (status === "SUBSCRIBED") {
                    conectado = true;
                    clearTimeout(reintento);
                    reintento = null;
                    estado("Realtime conectado");
                    cambio();
                }

                if (["CHANNEL_ERROR","TIMED_OUT","CLOSED"].includes(status)) {
                    recuperar();
                }
            });

            renovacion = setInterval(renovar,240000);

        } catch {
            recuperar();
        } finally {
            conectando = false;
        }
    }

    const alVolver = ()=>{
        if (activo) {
            cambio();
            if (!conectado) recuperar();
        }
    };

    const alDesconectar = ()=>{
        conectado = false;
        estado("Sin conexion: stock pendiente");
    };

    const alMostrar = ()=>{
        if (document.visibilityState === "visible") {
            alVolver();
        }
    };

    window.addEventListener("offline",alDesconectar);
    document.addEventListener("visibilitychange",alMostrar);
    window.addEventListener("online",alVolver);
    conectar();

    return ()=>{
        activo = false;
        clearTimeout(debounce);
        clearTimeout(reintento);
        clearInterval(renovacion);
        window.removeEventListener("offline",alDesconectar);
        document.removeEventListener("visibilitychange",alMostrar);
        window.removeEventListener("online",alVolver);
        if (supabase) supabase.removeAllChannels();
    };
}