import { createClient } from "@supabase/supabase-js";
import { crearClientePOSAutenticado } from "./authenticated-client.mjs";

export function crearSesionPOS({
    url,
    anonKey,
    crearSupabase = createClient
}) {
    const supabase = crearSupabase(url, anonKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: true,
            detectSessionInUrl: false,
            storageKey: "anttonela-pos-v2-temporal"
        }
    });

    let usuario = null;

    async function ingresar(email, password) {
        if (usuario) {
            await salir();
        }

        const { data, error } =
            await supabase.auth.signInWithPassword({
                email: String(email).trim(),
                password
            });

        if (error || !data?.user || !data?.session) {
            throw new Error("Credenciales incorrectas");
        }

        const meta = data.user.app_metadata || {};
        const rol = meta.pos_role;
        const vendedor = String(meta.pos_seller || "").trim();

        if (!["CAJERO", "ADMIN"].includes(rol) ||
            vendedor.length < 2 || vendedor.length > 80) {
            await supabase.auth.signOut({scope:"local"});
            throw new Error("Usuario no autorizado para caja");
        }

        usuario = {
            id: data.user.id,
            vendedor,
            rol
        };

        return {...usuario};
    }

    async function salir() {
        usuario = null;
        const {error} = await supabase.auth.signOut({
            scope: "local"
        });

        if (error) {
            throw new Error("No se pudo cerrar la sesion remota");
        }
    }

    function obtenerUsuario() {
        return usuario ? {...usuario} : null;
    }

    function obtenerAPI() {
        if (!usuario) {
            throw new Error("Ingrese sus credenciales");
        }

        return crearClientePOSAutenticado({
            supabase
        });
    }

    return {
        ingresar,
        salir,
        obtenerUsuario,
        obtenerAPI
    };
}