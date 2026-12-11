import { unstable_rethrow } from "next/navigation";
import { crearProducto } from "../actions";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ message: "Abre el formulario desde el panel de administración." }, { status: 403 });
  }

  try {
    await crearProducto(await request.formData());
    return Response.json({ saved: true });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Error al guardar un producto", error);
    const message = error instanceof Error ? error.message : "No se pudo guardar el producto.";
    return Response.json({ message }, { status: 400 });
  }
}
