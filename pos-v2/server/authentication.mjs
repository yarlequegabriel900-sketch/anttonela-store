import { createClient } from "@supabase/supabase-js";

export async function autenticarPOS(request) {

    const token = request.headers.get("authorization");

    if (!token?.startsWith("Bearer ")) {
        return null;
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!url || !key) {
        return null;
    }

    const supabase = createClient(url,key,{
        auth:{
            persistSession:false,
            autoRefreshToken:false
        }
    });

    const {data,error} = await supabase.auth.getUser(
        token.slice(7)
    );

    if (error || !data.user) {
        return null;
    }

    const metadata = data.user.app_metadata || {};

    const rol = metadata.pos_role;
    const vendedor = metadata.pos_seller;

    if (!["CAJERO","ADMIN"].includes(rol)) {
        return null;
    }

    if (typeof vendedor !== "string" ||
        vendedor.trim().length < 2 ||
        vendedor.trim().length > 80) {
        return null;
    }

    return {
        id:data.user.id,
        vendedor:vendedor.trim(),
        rol
    };
}

