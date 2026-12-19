import { crearClientePOS } from "./pos-api.mjs";

export function crearClientePOSAutenticado({
    supabase,
    baseUrl = "",
    fetchImpl = globalThis.fetch
}) {

    if (!supabase?.auth) {
        throw new Error("Sesion Supabase no configurada");
    }

    async function fetchAutenticado(url,opciones={}) {

        const {data,error} =
            await supabase.auth.getSession();

        const token = data?.session?.access_token;

        if (error || !token) {
            throw new Error(
                "Sesion vencida. Inicie sesion nuevamente."
            );
        }

        const headers = new Headers(opciones.headers);

        headers.set(
            "Authorization",
            "Bearer " + token
        );

        return fetchImpl(url,{
            ...opciones,
            headers,
            cache:"no-store"
        });
    }

    return crearClientePOS({
        baseUrl,
        fetchImpl:fetchAutenticado
    });
}
