export function normalizarCodigo(valor){

    return String(valor ?? "")
        .trim()
        .replace(/^\*|\*$/g,"")
        .trim()
        .toUpperCase();
}

export function normalizarTexto(valor){

    return String(valor ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g,"")
        .toUpperCase()
        .trim()
        .replace(/\s+/g," ");
}

export function crearCatalogoMemoria(){

    let indice=new Map();
    let registros=[];
    let actualizado=0;

    function cargar(productos){

        if(!Array.isArray(productos)){
            throw new Error("Catalogo invalido");
        }

        const nuevo=new Map();
        const lista=[];

        for(const p of productos){

            const codigo=normalizarCodigo(p.codigo);

            if(!codigo || nuevo.has(codigo)){
                throw new Error("Codigo invalido o duplicado");
            }

            if(typeof p.descripcion!=="string" ||
               !p.descripcion.trim()){
                throw new Error("Descripcion invalida");
            }

            const precio=p.precioSugerido;

            if(precio!==null &&
               (typeof precio!=="number" ||
                !Number.isFinite(precio) ||
                precio<0)){
                throw new Error("Precio invalido");
            }

            const stock = p.stock == null ||
                String(p.stock).trim() === ""
                ? null : Number(p.stock);

            const producto=Object.freeze({
                ...p,
                codigo,
                stock:Number.isSafeInteger(stock) && stock>=0
                    ? stock : null
            });

            nuevo.set(codigo,producto);

            lista.push({
                producto,
                texto:normalizarTexto(
                    codigo+" "+p.descripcion
                )
            });
        }

        indice=nuevo;
        registros=lista;
        actualizado=Date.now();

        return indice.size;
    }

    function buscarCodigo(codigo){

        return indice.get(
            normalizarCodigo(codigo)
        ) || null;
    }

    function buscar(texto="",limite=50){

        const consulta=normalizarTexto(texto);
        const maximo=Math.min(
            200,Math.max(1,Number(limite)||50)
        );

        const exacto=buscarCodigo(texto);

        if(exacto){
            return [exacto];
        }

        const palabras=consulta.split(" ")
            .filter(Boolean);

        const resultado=[];

        for(const r of registros){

            if(palabras.every(
                palabra=>r.texto.includes(palabra)
            )){
                resultado.push(r.producto);
            }

            if(resultado.length>=maximo){
                break;
            }
        }

        return resultado;
    }

    return {
        cargar,
        buscarCodigo,
        buscar,
        cantidad:()=>indice.size,
        actualizado:()=>actualizado
    };
}