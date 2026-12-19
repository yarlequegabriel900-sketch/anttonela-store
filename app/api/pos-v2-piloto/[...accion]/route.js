export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request,{params}) {

    const origen = "http://127.0.0.1:3106";

    if (
        process.env.NODE_ENV !== "development" ||
        process.env.POS_V2_LOCAL_PILOT !== "true" ||
        request.headers.get("origin") !== origen ||
        request.headers.get("host") !== "127.0.0.1:3106"
    ) {
        return new Response("No disponible",{status:404});
    }

    const {accion} = await params;

    const permitidas = [
        "catalogo","confirmar","operacion",
        "reimpresion","historial",
        "espera/guardar","espera/listar",
        "espera/recuperar","espera/eliminar"
    ];

    const ruta = accion.join("/");

    if (!permitidas.includes(ruta)) {
        return new Response("Ruta invalida",{status:404});
    }

    const respuesta = await fetch(
        "http://127.0.0.1:3105/api/pos-v2/"+ruta,
        {
            method:"POST",
            headers:{
                "Content-Type":"application/json",
                "Origin":"http://127.0.0.1:3105"
            },
            body:await request.text(),
            cache:"no-store"
        }
    );

    return new Response(await respuesta.text(),{
        status:respuesta.status,
        headers:{
            "Content-Type":"application/json",
            "Cache-Control":"no-store"
        }
    });
}
