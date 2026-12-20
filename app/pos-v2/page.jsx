"use client";
import {conectarInventarioRealtime} from "../../pos-v2/client/realtime.mjs";
import {imprimirVentaAutomatica} from "../../pos-v2/printing/auto-print.mjs";
import AccesoPOS from "../../pos-v2/client/AccesoPOS";
import MisTicketsPOS from "./MisTicketsPOS";

import { useState, useRef, useEffect } from "react";
import {crearCatalogoMemoria,normalizarCodigo} from "../../pos-v2/client/catalog-cache.mjs";

export default function CajaPOS() {
    return (
        <AccesoPOS>
            {({usuario,api}) => (
                <CajaPOSAutenticada
                    key={usuario.id}
                    usuario={usuario}
                    clienteAPI={api}
                />
            )}
        </AccesoPOS>
    );
}

function CajaPOSAutenticada({usuario,clienteAPI}) {

    const [codigo,setCodigo] = useState("");
    // POS_DISENO_EMPRESARIAL_V1
    const [catalogoVisible,setCatalogoVisible] = useState(false);
    const [cobroVisible,setCobroVisible] = useState(false);
    const [misTickets,setMisTickets] = useState(false);
    const [impresionesPendientes,setImpresionesPendientes] = useState(0);
    // POS_HISTORIAL_INTEGRADO_V1
    const [categoria,setCategoria] = useState("Todos");

        const cacheCatalogo = useRef(null);

    if (!cacheCatalogo.current) {
        cacheCatalogo.current=crearCatalogoMemoria();
    }

    const [revisionCatalogo,setRevisionCatalogo]=useState(0);
    const [consultaCatalogo,setConsultaCatalogo]=useState("");
    const [estadoCatalogo,setEstadoCatalogo]=useState("Cargando catalogo...");

    useEffect(()=>{

        let activo=true;
        let cargando=false;
        let pendiente=false;

        async function actualizar(){

            if(!activo) return;

            if(cargando){
                pendiente=true;
                return;
            }

            pendiente=false;

            cargando=true;

            try{

                const r=await clienteAPI.listarCatalogo();

                if(!activo) return;

                const cantidad=cacheCatalogo.current.cargar(
                    r.productos
                );

                setProductos(actual => actual.map(p => {
    const actualizado = cacheCatalogo.current.buscarCodigo(p.codigo);
    return actualizado
        ? {...p, stock: actualizado.stock}
        : p;
}));



setRevisionCatalogo(n=>n+1);

                setEstadoCatalogo(
                    cantidad+" productos disponibles"
                );

            }catch(e){

                if(activo){
                    setEstadoCatalogo(
                        cacheCatalogo.current.cantidad()
                        ? "Catalogo local: actualizacion pendiente"
                        : "Catalogo no disponible"
                    );
                }

            }finally{
                cargando=false;

                if(activo && pendiente){
                    pendiente=false;
                    void actualizar();
                }
            }
        }

        actualizar();

        const desconectar=conectarInventarioRealtime(clienteAPI,actualizar,setEstadoCatalogo);

        return ()=>{
            activo=false;
            desconectar();
        };

    },[clienteAPI]);

    const [productos,setProductos] = useState([]);
    const [ultimoEscaneo,setUltimoEscaneo] = useState(null);
    const tarjetaActiva = useRef(null);

    const cantidades = new Map(
        productos.map(p=>[p.codigo,p.cantidad])
    );

    const ultimoCodigo = cantidades.has(ultimoEscaneo?.codigo)
        ? ultimoEscaneo.codigo
        : null;

    const baseCatalogo = cacheCatalogo.current.buscar(
        consultaCatalogo,
        Math.max(100,cacheCatalogo.current.cantidad())
    );

    const visibles = new Set(
        baseCatalogo.map(p=>p.codigo)
    );

    const agregadosFuera = productos
        .filter(p=>!visibles.has(p.codigo))
        .map(p=>cacheCatalogo.current.buscarCodigo(p.codigo) || {
            codigo:p.codigo,
            descripcion:p.descripcion,
            precioSugerido:p.precio === "" ? null : p.precio,
            stock:p.stock
        });

    const catalogoPiloto = [
        ...agregadosFuera,
        ...baseCatalogo
    ];

    useEffect(()=>{

        const tarjeta = tarjetaActiva.current;
        const lista = tarjeta?.closest(".tarjetas");

        if (!lista || !ultimoCodigo) return;

        const t = tarjeta.getBoundingClientRect();
        const l = lista.getBoundingClientRect();

        if (t.top < l.top || t.bottom > l.bottom) {
            lista.scrollTo({
                top:lista.scrollTop+t.top-l.top,
                behavior:"smooth"
            });
        }

    },[ultimoEscaneo,ultimoCodigo,catalogoVisible]);
    const [cliente,setCliente] = useState("");
    const [documento,setDocumento] = useState("");
    const [tipo,setTipo] = useState("DNI");
    const [mensaje,setMensaje] = useState("");
    const [ocupado,setOcupado] = useState(false);
    const [incierto,setIncierto] = useState(false);
    const [venta,setVenta] = useState(null);

    const [pagos,setPagos] = useState({
        efectivo:0,yape:0,plin:0,otros:0
    });

    const operacion = useRef(null);
const versionEsperaV2 = useRef(0);

    function limpiarEsperaV2() {
        setProductos([]);
        setUltimoEscaneo(null);
        setCliente("");
        setDocumento("");
        setTipo("DNI");
        setCodigo("");
        setPagos({efectivo:0,yape:0,plin:0,otros:0});
        setVenta(null);
        setIncierto(false);
        operacion.current = null;
        versionEsperaV2.current = 0;
    }

    async function guardarVentaEsperaV2() {

        if (bloqueo.current || ocupado || incierto || venta) return;

        if (!productos.length) {
            setMensaje("No hay productos para guardar.");
            return;
        }

        bloqueo.current = true;
        setOcupado(true);

        try {

            operacion.current ||= crypto.randomUUID();

            const r = await api().guardarEspera({
                idOperacion:operacion.current,
                etiqueta:cliente || "CLIENTE GENERAL",
                version:versionEsperaV2.current,
                datos:{productos,cliente,documento,tipo,pagos}
            });

            if (!r.ok || !r.idBorrador) {
                throw new Error("Guardado no confirmado");
            }

            limpiarEsperaV2();
            setMensaje("VENTA GUARDADA EN ESPERA");

        } catch(e) {
            setMensaje("No se pudo guardar: "+e.message);
        } finally {
            bloqueo.current = false;
            setOcupado(false);
        }
    }

    const [panelEsperaV2,setPanelEsperaV2] = useState(false);
    const [listaEsperaV2,setListaEsperaV2] = useState([]);
    const [errorEsperaV2,setErrorEsperaV2] = useState("");

    async function abrirVentasEsperaV2() {
        if (bloqueo.current || ocupado || incierto) return;

        bloqueo.current = true;
        setOcupado(true);
        setErrorEsperaV2("");

        try {
            const r = await api().listarEspera();
            setListaEsperaV2(r.carritos || []);
            setPanelEsperaV2(true);
        } catch(e) {
            setMensaje("Error: "+e.message);
        } finally {
            bloqueo.current = false;
            setOcupado(false);
        }
    }

    async function recuperarEsperaV2(elegido) {
        if (bloqueo.current || ocupado || incierto) return;

        if (productos.length || venta || operacion.current) {
            setErrorEsperaV2("Finalice o guarde la venta actual primero.");
            return;
        }

        bloqueo.current = true;
        setOcupado(true);
        setErrorEsperaV2("");

        try {
            const r = await api().recuperarEspera(elegido.idBorrador);
            const d = r.datos;

            if (!Array.isArray(d?.productos)) {
                throw new Error("Carrito invalido");
            }

            setProductos(d.productos);
            setUltimoEscaneo(null);
            setCliente(d.cliente || "");
            setDocumento(d.documento || "");
            setTipo(d.tipo || "DNI");
            setPagos({
                efectivo:0,yape:0,plin:0,otros:0,
                ...d.pagos
            });

            operacion.current = r.idOperacion;
            versionEsperaV2.current = r.version;

            setPanelEsperaV2(false);
            setMensaje("VENTA RECUPERADA");

        } catch(e) {
            setErrorEsperaV2(e.message);
        } finally {
            bloqueo.current = false;
            setOcupado(false);
        }
    }

    async function eliminarEsperaV2(elegido) {
        if (bloqueo.current || ocupado || incierto) return;

        if (operacion.current === elegido.idOperacion) {
            setErrorEsperaV2("Este carrito esta abierto en la caja.");
            return;
        }

        if (!window.confirm("Eliminar esta venta pendiente?")) return;

        bloqueo.current = true;
        setOcupado(true);
        setErrorEsperaV2("");

        try {
            await api().eliminarEspera(
                elegido.idBorrador,elegido.version
            );

            setListaEsperaV2(prev =>
                prev.filter(c=>c.idBorrador!==elegido.idBorrador)
            );

        } catch(e) {
            setErrorEsperaV2(e.message);
        } finally {
            bloqueo.current = false;
            setOcupado(false);
        }
    }

    const bloqueo = useRef(false);
    const entrada = useRef(null);

    const dinero = n => Number(n).toFixed(2);

    const total = productos.reduce(
        (s,p)=>s+Math.round(p.precio*100)*p.cantidad,0
    )/100;

    const recibido = Object.values(pagos).reduce(
        (s,p)=>s+Math.round(Number(p)*100),0
    )/100;

    function api() {
        return clienteAPI;
    }

    async function agregar(e,codigoDirecto) {

        e?.preventDefault();

        if (bloqueo.current || incierto || venta ||
            !(codigoDirecto || codigo).trim()) return;

        bloqueo.current = true;
        setOcupado(true);

        try {

                        const codigoBuscado=normalizarCodigo(
                codigoDirecto || codigo
            );

            let p=cacheCatalogo.current.buscarCodigo(
                codigoBuscado
            );

            if(!p){
                p=await api().buscarProducto(codigoBuscado);
            }

            if (!p || !p.codigo) {
            throw new Error("Codigo no encontrado");
        }

            setProductos(actual=>{

                const existente = actual.find(
                    x=>x.codigo===p.codigo
                );

                if (existente) {
                    return actual.map(x=>
                        x.codigo===p.codigo
                        ? {...x,cantidad:x.cantidad+1}
                        : x
                    );
                }

                return [...actual,{
                    codigo:p.codigo,
                    descripcion:p.descripcion,
                    cantidad:1,
                    precio:p.precioSugerido == null ? "" : Number(p.precioSugerido),
                    normal:p.precioNormal,
                    stock:p.stock
                }];
            });

            setUltimoEscaneo({codigo:p.codigo});
            setCodigo("");
            setMensaje(p.precioSugerido == null
            ? "Producto agregado. Ingrese el precio manualmente."
            : "Producto agregado");

        } catch(e) {
            setMensaje(e.message);
        } finally {
            bloqueo.current = false;
            setOcupado(false);
            entrada.current?.focus();
        }
    }

    function editar(i,campo,valor) {

        if (bloqueo.current || incierto || venta) return;

        setProductos(actual=>actual.map((p,j)=>
            j===i ? {...p,[campo]:valor} : p
        ));
    }

    async function confirmar() {

        if (bloqueo.current || incierto ||
            venta || !productos.length) return;

        if (productos.some(p=>
            !Number.isInteger(p.cantidad) ||
            p.cantidad<=0 ||
            p.precio === "" ||
            !Number.isFinite(p.precio) ||
            p.precio<0
        )) {
            setMensaje("Revise cantidades y precios");
            return;
        }

        if (recibido<total || total<=0) {
            setMensaje("Revise los importes del pago");
            return;
        }

        bloqueo.current = true;
        setOcupado(true);

        operacion.current ||= crypto.randomUUID();

        try {

            const r = await api().confirmarVenta({
                idOperacion:operacion.current,
                productos,
                pagos,
                nombreCliente:cliente,
                dniCliente:tipo==="DNI"?documento:"",
                ceCliente:tipo==="CE"?documento:""
            });

            setVenta(r);
            setMensaje("VENTA CONFIRMADA: "+r.numero);

            if (
                window.localStorage.getItem(
                    "ANTTONELA_EPSON_AUTO"
                ) !== "0"
            ) {
                setMensaje("VENTA CONFIRMADA: "+r.numero+" | Enviando ticket Epson...");

                setImpresionesPendientes(n=>n+1);
                void imprimirVentaAutomatica(r)
                    .then(resultado=>{
                        if(resultado.ok && !resultado.omitida) {
                            setMensaje(actual =>
                                String(actual).startsWith("VENTA CONFIRMADA: "+r.numero)
                                ? "VENTA CONFIRMADA: "+r.numero+" | TICKET IMPRESO"
                                : actual
                            );
                        }
                        return resultado;
                    })
                    .catch(error=>{
                        setMensaje(actual =>
                            String(actual).startsWith("VENTA CONFIRMADA: "+r.numero)
                            ? "VENTA CONFIRMADA: "+r.numero+" | ERROR EPSON: "+error.message
                            : actual
                        );
                        return {ok:false,omitida:true};
                    })
                    .then(resultado=>{
                        if(!resultado.omitida) {
                            console.info(
                                "EPSON OK",r.numero
                            );
                        }
                    })
                    .catch(error=>{
                        console.error(
                            "EPSON:",r.numero,error.message
                        );

                        window.alert(
                            "Venta registrada: "+r.numero+
                            "\nImpresion no confirmada."+
                            "\nVerifique la impresora antes de reimprimir desde el historial."
                        );
                    })
                    .finally(()=>{
                        setImpresionesPendientes(n=>Math.max(0,n-1));
                    });
            }

        } catch(e) {

            setIncierto(true);

            setMensaje(
                "Resultado pendiente de verificar. ID: "+
                operacion.current+" - "+e.message
            );

        } finally {

            bloqueo.current = false;
            setOcupado(false);
        }
    }

    async function recuperar() {

        if (bloqueo.current || !operacion.current) return;

        bloqueo.current = true;
        setOcupado(true);

        try {

            const r = await api().consultarOperacion(
                operacion.current
            );

            setVenta(r);
            setIncierto(false);
            setMensaje("VENTA RECUPERADA: "+r.numero);

        } catch(e) {
            setMensaje(
                "No se pudo verificar. No repita el cobro. "+
                e.message
            );
        } finally {
            bloqueo.current = false;
            setOcupado(false);
        }
    }

    function nuevaVenta() {

        if (bloqueo.current || !venta) return;

        setProductos([]);
        setUltimoEscaneo(null);
        setCliente("");
        setDocumento("");
        setPagos({efectivo:0,yape:0,plin:0,otros:0});
        setVenta(null);
        setIncierto(false);
        setMensaje("");
        operacion.current = null;
        versionEsperaV2.current = 0;
    }

    const bloqueado = ocupado || incierto || Boolean(venta);

    useEffect(()=>{
        if(venta || incierto){
            setCobroVisible(false);
        }
    },[venta,incierto]);

    useEffect(()=>{
        if(cobroVisible){
            document.getElementById("pos-pago-efectivo")?.focus();
        }else if(!catalogoVisible && !venta && !incierto){
            entrada.current?.focus();
        }
    },[catalogoVisible,cobroVisible,venta,incierto]);

    return (
        <main className="pos">

{misTickets && (
    <MisTicketsPOS
        usuario={usuario}
        api={clienteAPI}
        onCerrar={()=>{
            setMisTickets(false);
            requestAnimationFrame(()=>entrada.current?.focus());
        }}
    />
)}
{panelEsperaV2 && (
    <div style={{
        position:"fixed",inset:0,zIndex:9999,
        background:"rgba(15,23,42,.70)",
        display:"flex",alignItems:"center",
        justifyContent:"center",padding:20
    }}>
        <section role="dialog" aria-modal="true"
            aria-label="Ventas en espera"
            style={{
                background:"#fff",width:"min(950px,100%)",
                borderRadius:16,padding:20,
                maxHeight:"85vh",overflow:"auto",
                boxShadow:"0 20px 60px #0004"
            }}>

            <div style={{
                background:"#111827",color:"#fff",
                padding:18,borderRadius:10,
                display:"flex",justifyContent:"space-between",
                alignItems:"center",gap:12
            }}>
                <strong>VENTAS EN ESPERA</strong>

                <button type="button"
                    disabled={ocupado}
                    onClick={()=>setPanelEsperaV2(false)}
                    style={{
                        background:"#2563eb",color:"#fff",
                        padding:12,borderRadius:8
                    }}>
                    CERRAR
                </button>
            </div>

            <div style={{
                background:"#e2e8f0",padding:14,
                borderRadius:8,margin:"16px 0",
                fontWeight:700
            }}>
                CARRITOS PENDIENTES: {listaEsperaV2.length}
            </div>

            {errorEsperaV2 && (
                <p style={{color:"#b91c1c",fontWeight:700}}>
                    {errorEsperaV2}
                </p>
            )}

            {!listaEsperaV2.length && (
                <p style={{padding:25,textAlign:"center"}}>
                    No hay ventas pendientes.
                </p>
            )}

            {listaEsperaV2.map(c=>(
                <div key={c.idBorrador} style={{
                    display:"flex",flexWrap:"wrap",
                    justifyContent:"space-between",
                    alignItems:"center",gap:12,
                    padding:16,marginBottom:10,
                    border:"1px solid #e2e8f0",
                    borderRadius:10,background:"#f8fafc"
                }}>
                    <div>
                        <strong>{c.etiqueta}</strong>
                        <div style={{fontSize:12,color:"#64748b"}}>
                            {c.idOperacion}
                        </div>
                    </div>

                    <div style={{display:"flex",gap:10}}>
                        <button type="button"
                            disabled={ocupado}
                            onClick={()=>recuperarEsperaV2(c)}
                            style={{
                                background:"#059669",color:"#fff",
                                padding:14,borderRadius:8,
                                fontWeight:700
                            }}>
                            RECUPERAR
                        </button>

                        <button type="button"
                            disabled={ocupado}
                            onClick={()=>eliminarEsperaV2(c)}
                            style={{
                                background:"#dc2626",color:"#fff",
                                padding:14,borderRadius:8,
                                fontWeight:700
                            }}>
                            ELIMINAR
                        </button>
                    </div>
                </div>
            ))}
        </section>
    </div>
)}
            <header>
                <h1>PRENDAS ANTTONELA</h1>
                <span>TIENDA FISICA | PUNTO DE VENTA</span>
            </header>

            <div className="barra">
    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
        <button
            type="button"
            disabled={ocupado || incierto || !!venta || !productos.length}
            onClick={guardarVentaEsperaV2}
            style={{background:"#d97706",color:"white",padding:"12px",borderRadius:8,fontWeight:700}}
        >
            GUARDAR EN ESPERA
        </button>
        <button
            type="button"
            disabled={ocupado || incierto}
            onClick={abrirVentasEsperaV2}
            style={{background:"#253b91",color:"white",padding:"12px",borderRadius:8,fontWeight:700}}
        >
            VENTAS EN ESPERA
        </button>
    </div>
    <button
        type="button"
        className="misTicketsBoton"
        disabled={
            ocupado ||
            incierto ||
            impresionesPendientes>0
        }
        onClick={()=>setMisTickets(true)}
    >
        MIS TICKETS
    </button>

    <span className="cajaIdentidad">{usuario.vendedor}</span>
    <button
        className="cambiar-vista"
        disabled={ocupado || incierto || !!venta || cobroVisible}
        onClick={()=>setCatalogoVisible(v=>!v)}
    >
        {catalogoVisible?"VOLVER A CAJA":"CATALOGO"}
    </button>
</div>

<div className={"distribucion "+(!catalogoVisible?"rapida":"")}>

{catalogoVisible && (
    <aside className="catalogo">
        <div className="cabecera-catalogo">
        <h2>Catalogo de productos</h2>
        <button
            type="button"
            onClick={()=>setCatalogoVisible(false)}
        >
            VOLVER A CAJA
        </button>
    </div>
        <p>{estadoCatalogo}</p>
        <input
            placeholder="Buscar por codigo o descripcion"
            value={consultaCatalogo}
            onChange={e=>setConsultaCatalogo(e.target.value)}
        />

        <div className="categorias">
            <span>Catalogo general</span>
        </div>

        <div className="tarjetas">
            {catalogoPiloto

                .map(p=>(
                    <button
                        key={p.codigo}
                        className={
                            "producto"+
                            (cantidades.has(p.codigo) ? " agregado" : "")+
                            (p.codigo===ultimoCodigo ? " ultimo" : "")
                        }
                        ref={p.codigo===ultimoCodigo ? tarjetaActiva : undefined}
                        disabled={bloqueado}
                        onClick={()=>agregar(null,p.codigo)}
                    >
                        <div className="miniatura">
                            <span>{p.codigo}</span>
                            <small>FOTO PENDIENTE</small>
                        </div>
                        <strong>{p.descripcion}</strong>
                        <small>
            {p.precioSugerido==null
                ? "Precio manual"
                : "S/ "+dinero(p.precioSugerido)}
        </small>
        <small>Stock: {p.stock ?? "Pendiente"}</small>

        {cantidades.has(p.codigo) && (
            <span className="marcaAgregado">
                {p.codigo===ultimoCodigo ? "ULTIMO ESCANEADO" : "AGREGADO"}
                {" | "}{cantidades.get(p.codigo)} UND.
            </span>
        )}
                    </button>
                ))
            }
        </div>
    </aside>
)}

<section className="panel venta-compacta" hidden={catalogoVisible}>

                <div className="escaneo-principal">
        <label htmlFor="pos-escaner">
            ESCANEAR CODIGO DE BARRAS
        </label>
        <form onSubmit={agregar} className="fila escaner">
                    <input
                        id="pos-escaner" ref={entrada}
                        placeholder="Escanea o escribe el codigo"
                        value={codigo}
                        disabled={bloqueado}
                        onChange={e=>setCodigo(e.target.value)}
                    />

                    <button disabled={bloqueado}>
                        AGREGAR
                    </button>
                </form>
    </div>

    <h2>Venta actual</h2>
<div className="indicadores">
    <span>CODIGOS: {productos.length}</span>
    <span>PRENDAS: {productos.reduce((s,p)=>s+p.cantidad,0)}</span>
</div>

                <div className="fila">
                    <input
                        placeholder="Nombre del cliente"
                        value={cliente}
                        disabled={bloqueado}
                        onChange={e=>setCliente(e.target.value)}
                    />

                    <select
                        value={tipo}
                        disabled={bloqueado}
                        onChange={e=>setTipo(e.target.value)}
                    >
                        <option>DNI</option>
                        <option>CE</option>
                    </select>

                    <input
                        placeholder="Documento"
                        value={documento}
                        disabled={bloqueado}
                        onChange={e=>setDocumento(e.target.value)}
                    />
                </div>



                {ultimoCodigo && (
                    <div className="avisoEscaneo" role="status">
                        AGREGADO: {ultimoCodigo}
                        {" - "}
                        {productos.find(p=>p.codigo===ultimoCodigo)?.descripcion}
                        {" | "}{cantidades.get(ultimoCodigo)} UND.
                    </div>
                )}

                <div className="tabla">
                    <table>
                        <thead>
                            <tr>
                                <th>Codigo</th>
                                <th>Descripcion</th>
                                <th>Stock</th>
                                <th>Cantidad</th>
                                <th>Precio</th>
                                <th>Total</th>
                                <th></th>
                            </tr>
                        </thead>

                        <tbody>
                            {productos.map((p,i)=>(
                                <tr key={p.codigo} className={p.codigo===ultimoCodigo?"filaEscaneada":undefined}>
                                    <td>{p.codigo}</td>
                                    <td>{p.descripcion}</td>
                                    <td>{p.stock ?? "Pendiente"}</td>
                                    <td>
                                        <input
                                            type="number"
                                            min="1"
                                            step="1"
                                            disabled={bloqueado}
                                            value={p.cantidad} onFocus={e=>e.target.select()}
                                            onChange={e=>editar(
                                                i,"cantidad",
                                                Number(e.target.value)
                                            )}
                                        />
                                    </td>
                                    <td>
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            disabled={bloqueado}
                                            value={p.precio} onFocus={e=>e.target.select()}
                                            onChange={e=>editar(
                                                i,"precio",
            e.target.value === ""
                ? ""
                : Number(e.target.value)
                                            )}
                                        />
                                    </td>
                                    <td>
                                        S/ {dinero(p.cantidad*p.precio)}
                                    </td>
                                    <td>
                                        <button
                                            disabled={bloqueado}
                                            onClick={()=>setProductos(
                                                a=>a.filter((_,j)=>i!==j)
                                            )}
                                        >X</button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                </section>

<section
    className="panel cierre-caja"
    hidden={catalogoVisible}
>
    <div className="resumen-compacto">
        <div>
            <span>TOTAL A PAGAR</span>
            <strong>S/ {dinero(total)}</strong>
        </div>

        {!venta && !incierto && (
            <button
                className="confirmar abrir-cobro"
                disabled={bloqueado || !productos.length}
                onClick={()=>setCobroVisible(true)}
            >
                CONFIRMAR COBRO
            </button>
        )}
    </div>

    <div className="acciones-cierre">
        {incierto && (
                    <button disabled={ocupado} onClick={recuperar}>
                        VERIFICAR OPERACION
                    </button>
                )}

                {venta && (
                    <button className="nuevaVenta" onClick={nuevaVenta}>
                        NUEVA VENTA
                    </button>
                )}

                <p role="status">{mensaje}</p>


    </div>
</section>

{cobroVisible && !venta && !incierto && (
    <div className="capa-cobro">
        <section
        className="panel cobro cobro-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Confirmar cobro"
        onKeyDown={e=>{
            if(e.key==="Escape" && !ocupado){
                setCobroVisible(false);
            }
            if(e.key==="Tab"){
                const visibles=[...e.currentTarget.querySelectorAll(
                    "button:not(:disabled),input:not(:disabled)"
                )];
                const primero=visibles[0];
                const ultimo=visibles[visibles.length-1];
                if(e.shiftKey && document.activeElement===primero){
                    e.preventDefault();
                    ultimo?.focus();
                }else if(!e.shiftKey && document.activeElement===ultimo){
                    e.preventDefault();
                    primero?.focus();
                }
            }
        }}
    >
    <div className="cabecera-cobro">
        <h2>Confirmar cobro</h2>
        <button
            type="button"
            disabled={ocupado}
            onClick={()=>setCobroVisible(false)}
        >
            CANCELAR
        </button>
    </div>

<button
    className="efectivoExacto"
    disabled={bloqueado || total<=0}
    onClick={()=>setPagos({
        efectivo:total,
        yape:0,
        plin:0,
        otros:0
    })}
>
    EFECTIVO EXACTO
</button>

                <div className="pagos">
                    {Object.keys(pagos).map(p=>(
                        <label key={p}>
                            {p.toUpperCase()}
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                id={"pos-pago-"+p} value={pagos[p] || ""} placeholder="0.00" onFocus={e=>e.target.select()}
                                disabled={bloqueado}
                                onChange={e=>setPagos(a=>({
                                    ...a,[p]:Number(e.target.value)
                                }))}
                            />
                        </label>
                    ))}
                </div>

                <div className="totales">
                    <strong>TOTAL: S/ {dinero(total)}</strong>
                    <span>Recibido: S/ {dinero(recibido)}</span>
                    <span>Vuelto: S/ {dinero(Math.max(0,recibido-total))}</span>
                </div>

                <button
                    className="confirmar"
                    disabled={bloqueado || !productos.length}
                    onClick={confirmar}
                >
                    {ocupado?"PROCESANDO...":"FINALIZAR VENTA E IMPRIMIR"}
                </button>


    <p role="status">{mensaje}</p>
    </section>

    </div>
)}

</div>

            <style jsx>{`
    .pos {
        min-height:100vh;
        width:100%;
        max-width:100vw;
        box-sizing:border-box;
        overflow-x:hidden;
        background:#f1f5f9;
        color:#0f172a;
        padding:16px;
        font-family:Arial,sans-serif;
    }

    .pos * {box-sizing:border-box;}

    header {
        background:#0f172a;
        color:white;
        padding:18px 24px;
        border-radius:10px;
    }

    h1 {font-size:24px;margin:0 0 6px;}
    h2 {font-size:17px;margin:12px 0;}

    .barra {
        display:flex;
        align-items:center;
        justify-content:space-between;
        gap:10px;
        margin:12px 0;
        font-size:13px;
        font-weight:bold;
    }

    .distribucion {
        display:grid;
        grid-template-columns:minmax(230px,28%) minmax(0,1fr);
        gap:14px;
        align-items:start;
    }

    .distribucion.rapida {
        grid-template-columns:minmax(0,1fr);
    }

    .catalogo,.panel {
        min-width:0;
        background:white;
        padding:16px;
        border:1px solid #e2e8f0;
        border-radius:12px;
    }

    .catalogo p {
        color:#64748b;
        font-size:12px;
    }

    .categorias {
        display:flex;
        flex-wrap:wrap;
        gap:6px;
        margin:12px 0;
    }

    .categorias button {
        background:#e2e8f0;
        color:#334155;
        font-size:12px;
        padding:8px;
    }

    .categorias .activo {
        background:#1d4ed8;
        color:white;
    }

    .tarjetas {
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
        gap:10px;
    }

    .producto {
        display:flex;
        flex-direction:column;
        gap:7px;
        text-align:left;
        background:white;
        color:#0f172a;
        border:1px solid #e2e8f0;
        padding:8px;
        min-width:0;
    }

    .miniatura {
        min-height:100px;
        display:flex;
        flex-direction:column;
        align-items:center;
        justify-content:center;
        gap:8px;
        background:#f1f5f9;
        border-radius:6px;
        color:#64748b;
    }

    .miniatura small {font-size:9px;}
    .producto strong {font-size:13px;}
    .producto small {font-size:11px;}

    .fila,.pagos {
        display:flex;
        flex-wrap:wrap;
        gap:10px;
        margin:12px 0;
    }

    input,select,button {
        min-width:0;
        padding:11px;
        border:1px solid #cbd5e1;
        border-radius:7px;
        font-size:15px;
    }

    .fila input {
        flex:1 1 130px;
        width:0;
    }

    button {
        background:#1e293b;
        color:white;
        cursor:pointer;
        font-weight:600;
    }

    button:disabled {
        opacity:.45;
        cursor:default;
    }

    .tabla {
        width:100%;
        overflow-x:auto;
        margin:12px 0;
    }

    table {
        width:100%;
        border-collapse:collapse;
        font-size:13px;
    }

    th {
        background:#f1f5f9;
        color:#475569;
    }

    th,td {
        padding:10px 7px;
        border-bottom:1px solid #e2e8f0;
        text-align:left;
    }

    td input {
        width:72px;
        font-weight:700;
    }

    .pagos {
        display:grid;
        grid-template-columns:repeat(2,minmax(0,1fr));
    }

    .pagos label {
        font-size:12px;
        font-weight:700;
    }

    .pagos input {
        display:block;
        width:100%;
        margin-top:5px;
        font-size:20px;
        font-weight:bold;
    }

    .totales {
        display:grid;
        gap:8px;
        text-align:right;
        padding:18px;
        background:#0f172a;
        color:white;
        border-radius:10px;
        margin:15px 0;
    }

    .totales strong {
        font-size:36px;
        color:#6ee7b7;
    }

    .confirmar {
        width:100%;
        background:#059669;
        font-size:20px;
        padding:18px;
    }

    p[role="status"] {
        font-weight:700;
        overflow-wrap:anywhere;
        color:#1d4ed8;
    }

    @media(max-width:900px) {
        .distribucion {
            grid-template-columns:minmax(180px,30%) minmax(0,1fr);
        }
        .tarjetas {
            grid-template-columns:minmax(0,1fr);
        }
    }

    @media(max-width:650px) {
        .distribucion {
            grid-template-columns:minmax(0,1fr);
        }
        .tarjetas {
            grid-template-columns:repeat(2,minmax(0,1fr));
        }
        .pos {padding:8px;}
    }

    /* POS_TRES_COLUMNAS_V1 */

    .pos {
        width:100%;
        max-width:100%;
        padding:12px;
    }

    header {
        padding:12px 18px;
    }

    h1 {
        font-size:22px;
    }

    .distribucion {
        grid-template-columns:
            minmax(190px,24%)
            minmax(0,1fr)
            minmax(240px,27%);
        gap:12px;
    }

    .distribucion.rapida {
        grid-template-columns:
            minmax(0,1fr)
            minmax(260px,30%);
    }

    .panel,.catalogo {
        padding:12px;
    }

    .cobro {
        position:sticky;
        top:12px;
    }

    .cobro h2 {
        margin-top:4px;
        padding-bottom:10px;
        border-bottom:1px solid #e2e8f0;
    }

    .pagos {
        grid-template-columns:
            repeat(2,minmax(0,1fr));
    }

    .pagos input {
        font-size:18px;
        padding:10px;
    }

    .totales {
        padding:15px;
    }

    .totales strong {
        font-size:28px;
    }

    .confirmar {
        font-size:17px;
        min-height:56px;
    }

    .tabla {
        min-height:180px;
        max-height:55vh;
        overflow:auto;
    }

    th {
        position:sticky;
        top:0;
        z-index:1;
    }

    .miniatura {
        min-height:85px;
    }

    @media(max-width:1100px) {
        .distribucion {
            grid-template-columns:
                minmax(0,1fr)
                minmax(240px,32%);
        }

        .catalogo {
            grid-column:1 / -1;
        }

        .tarjetas {
            grid-template-columns:
                repeat(4,minmax(0,1fr));
        }
    }

    @media(max-width:700px) {
        .distribucion,
        .distribucion.rapida {
            grid-template-columns:minmax(0,1fr);
        }

        .cobro {
            position:static;
        }

        .tarjetas {
            grid-template-columns:
                repeat(2,minmax(0,1fr));
        }
    }

    /* POS_CAJA_OPERATIVA_V1 */

    .indicadores {
        display:flex;
        flex-wrap:wrap;
        gap:8px;
        margin:10px 0;
    }

    .indicadores span {
        background:#e2e8f0;
        color:#334155;
        border-radius:6px;
        padding:8px 12px;
        font-size:12px;
        font-weight:700;
    }

    .efectivoExacto {
        width:100%;
        background:#dbeafe;
        color:#1e40af;
        border:1px solid #bfdbfe;
        font-size:13px;
        margin:5px 0;
    }

    .producto:hover:not(:disabled) {
        border-color:#2563eb;
        background:#eff6ff;
    }

    .producto small {
        color:#047857;
        font-weight:700;
    }

    /* POS_INTERFAZ_INTUITIVA_V2 */

    .pos {
        background:#eef2f7;
        padding:12px;
    }

    .barra {
        flex-wrap:wrap;
        gap:10px;
        padding:12px;
        background:white;
        border:1px solid #dce4ee;
        border-radius:12px;
    }

    .barra button {
        min-height:46px;
        font-size:13px;
    }

    .misTicketsBoton {
        background:#075985;
        padding:12px 20px;
    }

    .cajaIdentidad {
        color:#334155;
        background:#e2e8f0;
        padding:10px 14px;
        border-radius:8px;
    }

    .distribucion {
        grid-template-columns:
            minmax(190px,23%)
            minmax(0,1fr)
            minmax(245px,27%);
        gap:12px;
    }

    .catalogo,.panel {
        border-radius:14px;
        box-shadow:0 2px 8px #162b4610;
    }

    .catalogo > input {
        width:100%;
        min-height:46px;
        font-size:15px;
    }

    .tarjetas {
        position:relative;
        max-height:62vh;
        overflow:auto;
        padding:4px;
        overscroll-behavior:contain;
    }

    .producto {
        border:2px solid #e2e8f0;
        padding:10px;
        border-radius:10px;
        transition:background .15s,border-color .15s;
    }

    .producto.agregado,
    .producto.agregado:hover:not(:disabled) {
        background:#e4f8e9;
        border-color:#22a55b;
        color:#14532d;
    }

    .producto.ultimo,
    .producto.ultimo:hover:not(:disabled) {
        background:#c6f6d5;
        border-color:#08783e;
        box-shadow:inset 0 0 0 1px #08783e;
        color:#14532d;
    }

    .producto.agregado .miniatura {
        background:#d1f2dc;
        color:#166534;
    }

    .marcaAgregado {
        display:block;
        font-size:10px;
        font-weight:800;
        background:#08783e;
        color:white;
        padding:6px;
        border-radius:6px;
    }

    .miniatura > span {
        font-size:18px;
        font-weight:800;
    }

    .escaner input {
        min-height:54px;
        font-size:17px;
        font-weight:bold;
        border:2px solid #64748b;
    }

    .escaner button {
        min-height:54px;
        min-width:95px;
    }

    .avisoEscaneo {
        background:#dcfce7;
        color:#14532d;
        border:1px solid #86efac;
        padding:10px;
        border-radius:8px;
        font-size:13px;
        font-weight:800;
    }

    .filaEscaneada td {
        background:#e8f8ed;
    }

    td input {
        min-height:43px;
        font-size:16px;
    }

    .efectivoExacto {
        min-height:48px;
    }

    .pagos input {
        min-height:48px;
        font-size:20px;
    }

    .totales {
        padding:18px 14px;
    }

    .totales strong {
        font-size:clamp(24px,2.3vw,38px);
    }

    .confirmar {
        min-height:60px;
        background:#047857;
        border:0;
    }

    .nuevaVenta {
        width:100%;
        min-height:49px;
        margin-top:10px;
        background:#1d4ed8;
    }

    @media(max-width:1100px) {
        .distribucion {
            grid-template-columns:
                minmax(0,1fr)
                minmax(245px,32%);
        }

        .catalogo {
            grid-column:1 / -1;
        }

        .tarjetas {
            max-height:210px;
            grid-template-columns:
                repeat(4,minmax(0,1fr));
        }

        .miniatura {
            min-height:58px;
        }
    }

    @media(max-width:700px) {
        .distribucion,
        .distribucion.rapida {
            grid-template-columns:minmax(0,1fr);
        }

        .tarjetas {
            grid-template-columns:
                repeat(2,minmax(0,1fr));
            max-height:230px;
        }

        .cobro {
            position:static;
        }

        .totales strong {
            font-size:30px;
        }
    }


/* POS_CAJA_COMPACTA_V3 */

.pos {
    background:#f0f3f7;
    color:#17263d;
    padding:14px;
}

header {
    background:#17263d;
    padding:16px 20px;
    border-radius:12px;
}

.barra {
    background:#fff;
    padding:12px;
    border:1px solid #dce3ea;
    border-radius:12px;
    flex-wrap:wrap;
}

.barra button {
    min-height:44px;
    border-radius:8px;
}

.cambiar-vista {
    background:#17263d;
    color:#fff;
}

.distribucion,
.distribucion.rapida {
    display:grid;
    grid-template-columns:minmax(0,1fr);
    gap:12px;
    align-items:start;
}

.panel[hidden] {
    display:none !important;
}

.venta-compacta {
    width:100%;
    padding:18px;
    border-radius:12px;
}

.escaneo-principal {
    background:#f0f6ff;
    border:1px solid #cbdcf1;
    border-radius:10px;
    padding:14px;
    margin-bottom:18px;
}

.escaneo-principal label {
    display:block;
    color:#354d69;
    font-size:13px;
    font-weight:700;
    margin-bottom:8px;
}

.escaneo-principal .fila {
    margin:0;
}

.escaneo-principal input {
    background:#fff;
    color:#17263d;
    font-size:22px;
    font-weight:700;
    min-height:54px;
}

.escaneo-principal button {
    min-height:54px;
    padding:12px 24px;
    background:#17263d;
}

.venta-compacta h2 {
    font-size:20px;
    color:#17263d;
}

.venta-compacta input,
.venta-compacta select {
    background:#fff;
    color:#17263d;
}

.venta-compacta .tabla {
    min-height:180px;
    max-height:48vh;
}

.venta-compacta table {
    font-size:15px;
    color:#17263d;
}

.venta-compacta td,
.venta-compacta th {
    padding:12px;
}

.venta-compacta td input {
    font-size:17px;
    min-width:78px;
    text-align:center;
}

.indicadores span {
    background:#eef2f7;
    font-size:14px;
    padding:9px 14px;
}

.cierre-caja {
    padding:16px 20px;
    border-radius:12px;
    position:sticky;
    bottom:0;
    z-index:5;
    box-shadow:0 -4px 18px #17263d0c;
}

.resumen-compacto {
    display:flex;
    justify-content:space-between;
    align-items:center;
    flex-wrap:wrap;
    gap:14px;
}

.resumen-compacto span {
    display:block;
    color:#52647b;
    font-weight:700;
    font-size:12px;
}

.resumen-compacto strong {
    display:block;
    font-size:38px;
    color:#17263d;
}

.abrir-cobro {
    width:auto;
    min-width:260px;
    background:#087b4c;
    border:0;
    font-size:18px;
}

.acciones-cierre {
    display:flex;
    flex-wrap:wrap;
    align-items:center;
    gap:10px;
}

.acciones-cierre p:empty {
    display:none;
}

.acciones-cierre p {
    margin:10px 0 0;
}

.capa-cobro {
    position:fixed;
    inset:0;
    background:rgba(15,23,42,.65);
    z-index:10000;
    display:flex;
    justify-content:center;
    align-items:center;
    padding:16px;
}

.cobro-modal {
    position:relative;
    top:auto;
    width:min(520px,100%);
    max-height:90vh;
    overflow:auto;
    background:#fff;
    color:#17263d;
    padding:24px;
    border-radius:18px;
    box-shadow:0 20px 70px #0005;
}

.cabecera-cobro {
    display:flex;
    align-items:center;
    justify-content:space-between;
    gap:12px;
    margin-bottom:12px;
}

.cabecera-cobro h2 {
    border:0;
    padding:0;
    margin:0;
    font-size:22px;
}

.cabecera-cobro button {
    background:#eef2f7;
    color:#334155;
}

.cobro-modal .pagos {
    display:grid;
    grid-template-columns:repeat(2,minmax(0,1fr));
    gap:14px;
}

.cobro-modal .pagos input {
    font-size:23px;
    min-height:54px;
    background:#fff;
    color:#17263d;
}

.cobro-modal .totales {
    padding:20px;
    background:#17263d;
}

.cobro-modal .totales strong {
    font-size:34px;
    color:#86efac;
}

.cobro-modal .confirmar {
    width:100%;
    background:#087b4c;
    min-height:60px;
}

.catalogo {
    width:100%;
    grid-column:1/-1;
    padding:18px;
}

.cabecera-catalogo {
    display:flex;
    align-items:center;
    justify-content:space-between;
    flex-wrap:wrap;
    gap:12px;
}

.cabecera-catalogo h2 {
    font-size:23px;
}

.catalogo > input {
    width:100%;
    min-height:46px;
    margin:12px 0;
    background:#fff;
    color:#17263d;
}

.catalogo .tarjetas {
    display:grid;
    grid-template-columns:
        repeat(auto-fill,minmax(150px,1fr));
    gap:12px;
    max-height:none;
    overflow:visible;
}

.catalogo .producto {
    min-height:140px;
    padding:12px;
    border-radius:10px;
}

.catalogo .producto strong {
    font-size:15px;
    color:#17263d;
}

@media(max-width:650px) {
    .pos {
        padding:8px;
    }

    .distribucion,
    .distribucion.rapida {
        grid-template-columns:minmax(0,1fr);
    }

    .venta-compacta {
        padding:10px;
    }

    .escaneo-principal input {
        font-size:17px;
    }

    .resumen-compacto strong {
        font-size:28px;
    }

    .abrir-cobro {
        min-width:0;
        font-size:15px;
    }

    .catalogo .tarjetas {
        grid-template-columns:
            repeat(2,minmax(0,1fr));
    }
}

`}</style>
        </main>
    );
}
