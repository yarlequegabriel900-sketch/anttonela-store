import { cargarEpson } from "./epson-loader.mjs";
import { prepararTextoTicketEpsonTiendaV1 } from "./ticket-epson.mjs";
import { imprimirTicketEpsonTiendaV1 } from "./epson-transport.mjs";

const enviados = new Set();

export async function imprimirVentaAutomatica(venta) {

    if (!venta?.ok || !venta.numero) {
        throw new Error("Venta no confirmada");
    }

    if (venta.duplicada || enviados.has(venta.numero)) {
        return { omitida:true };
    }

    enviados.add(venta.numero);

    await cargarEpson();

    const texto = prepararTextoTicketEpsonTiendaV1(venta);

    return new Promise((resolve,reject)=>{

        const timeout = setTimeout(()=>{
            reject(new Error("Resultado de impresion incierto"));
        },35000);

        try {

            imprimirTicketEpsonTiendaV1(
                texto,
                (ok,mensaje)=>{
                    clearTimeout(timeout);

                    if(ok === true) {
                        resolve({ok:true});
                    } else {
                        reject(new Error(
                            mensaje || "Impresion no confirmada"
                        ));
                    }
                },
                {}
            );

        } catch(error) {
            clearTimeout(timeout);
            reject(error);
        }
    });
}
