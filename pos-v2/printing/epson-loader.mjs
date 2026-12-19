let cargaPendiente;

export function cargarEpson() {

    if (typeof window === "undefined") {
        return Promise.reject(
            new Error("Epson requiere navegador")
        );
    }

    if (window.epson?.ePOSDevice) {
        return Promise.resolve(window.epson);
    }

    if (!cargaPendiente) {

        cargaPendiente = new Promise((resolve,reject)=>{

            const script = document.createElement("script");

            script.src = "/pos-v2/vendor/epson-sdk.js";
            script.async = true;

            const timeout = setTimeout(()=>{
                script.remove();
                reject(new Error("Tiempo de carga Epson agotado"));
            },10000);

            script.onload = ()=>{
                clearTimeout(timeout);

                if(window.epson?.ePOSDevice) {
                    resolve(window.epson);
                } else {
                    script.remove();
                    reject(new Error("SDK Epson incompatible"));
                }
            };

            script.onerror = ()=>{
                clearTimeout(timeout);
                script.remove();
                reject(new Error("No se pudo cargar SDK Epson"));
            };

            document.head.appendChild(script);
        }).catch(error=>{
            cargaPendiente = undefined;
            throw error;
        });
    }

    return cargaPendiente;
}
