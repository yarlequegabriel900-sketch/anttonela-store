"use client";
import {conectarInventarioRealtime} from "../../pos-v2/client/realtime.mjs";
import {imprimirVentaAutomatica} from "../../pos-v2/printing/auto-print.mjs";
import AccesoPOS from "../../pos-v2/client/AccesoPOS";
import MisTicketsPOS from "./MisTicketsPOS";

import { useState, useRef, useEffect } from "react";
import {crearCatalogoMemoria,normalizarCodigo} from "../../pos-v2/client/catalog-cache.mjs";

// POS_COBRO_COMPACTO_V1
const POS_MEDIOS_COBRO = {
    efectivo:"Efectivo",yape:"Yape",plin:"Plin",otros:"Transferencia / Otros"
};

// POS_PAGO_MIXTO_EXPLICITO_V2
function modoCobroInicial(pagos) {
    return Object.keys(POS_MEDIOS_COBRO).filter(k=>Number(pagos[k])!==0).length>1
        ?"mixto":medioCobroInicial(pagos);
}
function pagosDeMedioUnico(pagos,medio) {
    return Object.fromEntries(Object.keys(POS_MEDIOS_COBRO).map(k=>[k,k===medio?pagos[k]:0]));
}
function medioMixtoSiguiente(pagos,actual) {
    const medios=Object.keys(POS_MEDIOS_COBRO);
    return medios.find(k=>k!==actual && Number(pagos[k])===0)||actual;
}
function medioCobroInicial(pagos) {
    return Object.keys(POS_MEDIOS_COBRO).find(k=>Number(pagos[k])>0)||"efectivo";
}

function importeExactoMedio(pagos,total,medio) {
    if(!Object.prototype.hasOwnProperty.call(POS_MEDIOS_COBRO,medio) || !Number.isFinite(total) ||
        Object.values(pagos).some(v=>!Number.isFinite(Number(v))||Number(v)<0)) return pagos;
    const otrosCentavos=Object.keys(POS_MEDIOS_COBRO).filter(k=>k!==medio)
        .reduce((s,k)=>s+Math.round(Number(pagos[k]||0)*100),0);
    return {...pagos,[medio]:Math.max(0,Math.round(total*100)-otrosCentavos)/100};
}

export default function CajaPOS() {
    return (
        <AccesoPOS>
            {({usuario,api,salir}) => (
                <CajaPOSAutenticada
                    key={usuario.id}
                    usuario={usuario}
                    clienteAPI={api}
                    salir={salir}
                />
            )}
        </AccesoPOS>
    );
}

function CajaPOSAutenticada({usuario,clienteAPI,salir}) {

    const [codigo,setCodigo] = useState("");
    // POS_DISENO_EMPRESARIAL_V1
    const [catalogoVisible,setCatalogoVisible] = useState(false);
    const [cobroVisible,setCobroVisible] = useState(false);
    const [medioPago,setMedioPago] = useState("efectivo");
    const [modoPago,setModoPago] = useState("efectivo");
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
    // POS_ESTABILIDAD_401_V1: immutable snapshot of an attempted sale, scoped to this tab and cashier.
    const intentoPOS = useRef(null);
    const claveIntentoPOS = "ANTTONELA_POS_V2_PENDIENTE_V1:"+usuario.vendedor;

    function guardarIntentoPOS(datos) {
        intentoPOS.current=datos;
        try { sessionStorage.setItem(claveIntentoPOS,JSON.stringify(datos)); } catch {}
    }
    function borrarIntentoPOS() {
        intentoPOS.current=null;
        try { sessionStorage.removeItem(claveIntentoPOS); } catch {}
    }
    useEffect(()=>{
        try {
            const d=JSON.parse(sessionStorage.getItem(claveIntentoPOS)||"null");
            if(!d || !/^[a-zA-Z0-9_-]{16,80}$/.test(d.idOperacion||"") ||
                !Array.isArray(d.productos) || !d.productos.length || !d.pagos) return;
            intentoPOS.current=d;
            operacion.current=d.idOperacion;
            setProductos(d.productos);
            setPagos({efectivo:0,yape:0,plin:0,otros:0,...d.pagos});
            setCliente(d.nombreCliente||"");
            setTipo(d.ceCliente?"CE":"DNI");
            setDocumento(d.ceCliente||d.dniCliente||"");
            setIncierto(true);
            setMensaje("Venta pendiente recuperada. Verifique la operacion antes de cobrar nuevamente. ID: "+d.idOperacion);
        } catch {}
    },[claveIntentoPOS]);

const versionEsperaV2 = useRef(0);

    function cambiarModoPago(modo) {
        if(bloqueo.current || ocupado || incierto || venta) return;
        if(modo==="mixto"){
            setModoPago("mixto");
            return;
        }
        if(!Object.prototype.hasOwnProperty.call(POS_MEDIOS_COBRO,modo)) return;
        const otros=Object.keys(POS_MEDIOS_COBRO).some(k=>k!==modo && Number(pagos[k])!==0);
        if(otros && !window.confirm("Cambiar a "+POS_MEDIOS_COBRO[modo]+" quitará los importes de los otros medios. ¿Continuar?")) return;
        if(otros) setPagos(a=>pagosDeMedioUnico(a,modo));
        setModoPago(modo);
        setMedioPago(modo);
    }

    function limpiarEsperaV2() {
        setProductos([]);
        setUltimoEscaneo(null);
        setCliente("");
        setDocumento("");
        setTipo("DNI");
        setMedioPago("efectivo");
        setModoPago("efectivo");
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

        const documentoNormal=String(documento||"").trim();
        if (String(cliente||"").trim().length>100 ||
            (documentoNormal && (tipo==="DNI" ? !/^\d{8}$/.test(documentoNormal) : !/^[A-Za-z0-9]{1,20}$/.test(documentoNormal)))) {
            setMensaje("Revise los datos del cliente y el documento");
            return;
        }
        const digitales=Math.round(Number(pagos.yape||0)*100)+Math.round(Number(pagos.plin||0)*100)+Math.round(Number(pagos.otros||0)*100);
        if (Object.values(pagos).some(v=>!Number.isFinite(Number(v)) || Number(v)<0) ||
            digitales>Math.round(total*100)) {
            setMensaje("Revise los importes: los pagos digitales no pueden superar el total");
            return;
        }

        bloqueo.current=true;
        setOcupado(true);
        try {
            operacion.current ||= crypto.randomUUID();
            const datos=JSON.parse(JSON.stringify({
                idOperacion:operacion.current,productos,pagos,
                nombreCliente:cliente,dniCliente:tipo==="DNI"?documentoNormal:"",
                ceCliente:tipo==="CE"?documentoNormal:""
            }));
            guardarIntentoPOS(datos);
            await registrarIntentoPOS(datos);
        } catch(e) {
            if((e.status===401 && e.codigo==="SESION_INVALIDA") ||
                (e.status===422 && e.codigo==="VENTA_RECHAZADA")) {
                borrarIntentoPOS();
                setIncierto(false);
                setMensaje(e.status===401?
                    "Acceso pendiente. La venta no fue enviada; vuelva a confirmar al validar su clave.":e.message);
            } else {
                setIncierto(true);
                setMensaje("Resultado pendiente de verificar. No repita el cobro. ID: "+operacion.current+" - "+e.message);
            }
        } finally {
            bloqueo.current=false;
            setOcupado(false);
        }
    }

    async function registrarIntentoPOS(datos) {
        const r=await api().confirmarVenta(datos);
            if(!r?.ok || !r.numero) throw new Error("Respuesta de venta no confirmada");
            setVenta(r);
            setIncierto(false);
            borrarIntentoPOS();
            setMensaje("VENTA CONFIRMADA: "+r.numero);

            let impresionActiva=true;
            try { impresionActiva=window.localStorage.getItem("ANTTONELA_EPSON_AUTO")!=="0"; } catch {}
            if (impresionActiva) {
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

    }

    async function recuperar() {
        if(bloqueo.current || !operacion.current) return;
        bloqueo.current=true;
        setOcupado(true);
        try {
            let r;
            try {
                r=await api().consultarOperacion(operacion.current);
            } catch(e) {
                if(e.status!==404 || e.codigo!=="OPERACION_NO_ENCONTRADA") throw e;
                const datos=intentoPOS.current;
                if(!datos || datos.idOperacion!==operacion.current) {
                    setMensaje("No aparece registrada. Sin copia de la solicitud original; consulte al administrador. ID: "+operacion.current);
                    return;
                }
                if(!window.confirm("La venta no aparece registrada. Registrar la MISMA operacion con el pago ya ingresado? No vuelva a recibir dinero del cliente.")) {
                    setMensaje("Operacion pendiente. Puede verificarla nuevamente. ID: "+operacion.current);
                    return;
                }
                // Same ID and original payload. The database prevents duplicate sales and stock movements.
                await registrarIntentoPOS(datos);
                return;
            }
            if(!r?.ok || !r.numero) throw new Error("Respuesta de operacion no confirmada");
            setVenta(r);
            setIncierto(false);
            borrarIntentoPOS();
            setMensaje("VENTA RECUPERADA: "+r.numero+" | Reimprima desde Mis tickets si hace falta.");
        } catch(e) {
            setMensaje("No se pudo verificar. No repita el cobro. ID: "+operacion.current+" - "+e.message);
        } finally {
            bloqueo.current=false;
            setOcupado(false);
        }
    }

    function nuevaVenta() {

        if (bloqueo.current || !venta) return;

        setProductos([]);
        setUltimoEscaneo(null);
        setCliente("");
        setDocumento("");
        setTipo("DNI");
        setMedioPago("efectivo");
        setModoPago("efectivo");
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
            document.getElementById("pos-pago-importe")?.focus();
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
            <header className="pos-top">
    <div className="pos-brand">
        <div className="pos-mark">PA</div>
        <div><h1>PRENDAS ANTTONELA</h1><p>Tienda física · Punto de venta</p></div>
    </div>
    <div className="pos-session">
        <span className="pos-dot" aria-hidden="true"></span>
        <strong>{usuario.vendedor}</strong>
        <button type="button" className="pos-logout" disabled={ocupado || incierto || impresionesPendientes>0} onClick={salir}>Cerrar sesión</button>
    </div>
</header>

<nav className="pos-nav" aria-label="Navegación de caja">
    <button type="button" className={!catalogoVisible?"pos-active":""} disabled={ocupado || cobroVisible} onClick={()=>setCatalogoVisible(false)}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M3 16v3a2 2 0 0 0 2 2h3"/><path d="M7 8v8M10 8v8M14 8v8M17 8v8"/></svg> Caja rápida</button>
    <button type="button" className={catalogoVisible?"pos-active":""} disabled={bloqueado || cobroVisible} onClick={()=>setCatalogoVisible(true)}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg> Catálogo</button>
    <button type="button" disabled={ocupado || incierto || cobroVisible} onClick={abrirVentasEsperaV2}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg> En espera</button>
    <button type="button" className="pos-tickets" disabled={ocupado || incierto || cobroVisible || impresionesPendientes>0} onClick={()=>setMisTickets(true)}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2z"/><path d="M9 9h6M9 13h6M9 17h4"/></svg> Mis tickets</button>
</nav>

<div className="pos-work">
{catalogoVisible ? (
    <section className="pos-catalog">
        <div className="pos-heading">
            <div><h2>Catálogo de productos</h2><p>{estadoCatalogo}</p></div>
            <button type="button" className="pos-secondary" onClick={()=>setCatalogoVisible(false)}>Volver a caja</button>
        </div>
        <input className="pos-search" aria-label="Buscar catálogo" placeholder="Buscar por código o prenda" value={consultaCatalogo} onChange={e=>setConsultaCatalogo(e.target.value)}/>
        <div className="tarjetas">
            {catalogoPiloto.map(p=>(
                <button type="button" key={p.codigo}
                    className={"pos-card"+(cantidades.has(p.codigo)?" pos-selected":"")+(p.codigo===ultimoCodigo?" pos-latest":"")}
                    ref={p.codigo===ultimoCodigo?tarjetaActiva:undefined}
                    disabled={bloqueado}
                    onClick={()=>agregar(null,p.codigo)}>
                    <strong className="pos-card-code">{p.codigo}</strong>
                    {cantidades.has(p.codigo) && <span className="pos-qty-badge">×{cantidades.get(p.codigo)}</span>}
                    <span className="pos-card-name">{p.descripcion}</span>
                    <b className="pos-card-price">{p.precioSugerido==null?"Precio manual":"S/ "+dinero(p.precioSugerido)}</b>
                    <small className="pos-card-stock">Stock: {p.stock ?? "Pendiente"}</small>
                </button>
            ))}
            {!catalogoPiloto.length && <p>No se encontraron productos.</p>}
        </div>
    </section>
) : (
<>
    <form onSubmit={agregar} className="pos-scan">
        <div className="pos-scan-icon" aria-hidden="true">▥</div>
        <label htmlFor="pos-escaner">ESCANEAR CÓDIGO DE BARRAS
            <input id="pos-escaner" ref={entrada}
                placeholder="Escanea o escribe un código" autoComplete="off"
                value={codigo} disabled={bloqueado}
                onChange={e=>setCodigo(e.target.value)}/>
        </label>
        <button type="submit" className="pos-dark" disabled={bloqueado}>Agregar</button>
    </form>

    <section className="pos-sale">
        <div className="pos-heading">
            <h2>Venta actual</h2>
            <button type="button" className="pos-secondary"
                disabled={ocupado || incierto || !!venta || !productos.length}
                onClick={guardarVentaEsperaV2}>Guardar en espera</button>
        </div>

        <div className={"pos-last"+(ultimoCodigo?"":" pos-last-empty")} role="status">
            <span className="pos-check" aria-hidden="true">{ultimoCodigo?"✓":"▥"}</span>
            {ultimoCodigo ? (
                <>
                    <div><small>ÚLTIMA PRENDA ESCANEADA</small>
                        <strong>{ultimoCodigo} · {productos.find(p=>p.codigo===ultimoCodigo)?.descripcion}</strong>
                    </div>
                    {productos.map((p,i)=>p.codigo===ultimoCodigo && (
    <div className="pos-last-controls" key={p.codigo}>
        <label className="pos-last-price">
            <span>S/</span>
            <input type="number" min="0" step="0.01"
                aria-label="Precio de ultima prenda"
                inputMode="decimal"
                disabled={bloqueado}
                value={p.precio}
                onFocus={e=>e.target.select()}
                onChange={e=>editar(i,"precio",e.target.value===""?"":Number(e.target.value))}/>
        </label>
        <div className="pos-last-buttons">
            <button type="button" disabled={bloqueado || p.cantidad<=1}
                aria-label="Restar unidad"
                onClick={()=>editar(i,"cantidad",p.cantidad-1)}>−</button>
            <button type="button" disabled={bloqueado}
                aria-label="Sumar unidad"
                onClick={()=>editar(i,"cantidad",p.cantidad+1)}>+</button>
        </div>
    </div>
))}
<b className="pos-lastqty">×{cantidades.get(ultimoCodigo)}</b>
                </>
            ) : (
                <div><strong>Esperando el primer código</strong><small>Escanea una prenda para comenzar</small></div>
            )}
        </div>

        <div className="pos-counters">
            <span><b>{productos.length}</b> códigos</span>
            <span><b>{productos.reduce((s,p)=>s+p.cantidad,0)}</b> prendas</span>
        </div>

        <div className="pos-table">
            <table>
                <thead><tr><th>Producto / P. unit.</th><th>Cant.</th><th>Subtotal</th></tr></thead>
                <tbody>
                {productos.map((p,i)=>(
                    <tr key={p.codigo} className={p.codigo===ultimoCodigo?"pos-current":""}>
                        <td>
                            <strong className="pos-product-name">{p.descripcion}</strong>
                            <span className="pos-code-line">{p.codigo} · Stock: {p.stock ?? "Pendiente"}</span>
                            <label className={"pos-price-edit"+(p.precio===""?" pos-price-pendiente":"")}>
                                <span className="pos-price-caption">{p.precio===""?"Precio manual":"Precio unitario"}</span>
                                <span className="pos-price-value"><span>S/</span><input aria-label={"Precio unitario de "+p.codigo} type="number" min="0" step="0.01"
                                    disabled={bloqueado} value={p.precio}
                                    inputMode="decimal" placeholder="0.00"
                                    onFocus={e=>e.target.select()}
                                    onChange={e=>editar(i,"precio",e.target.value===""?"":Number(e.target.value))}/></span>
                            </label>
                        </td>
                        <td>
                            <div className="pos-quantity">
                                <button type="button" aria-label={"Restar a "+p.codigo} disabled={bloqueado}
                                    onClick={()=>p.cantidad>1?editar(i,"cantidad",p.cantidad-1):setProductos(a=>a.filter((_,j)=>i!==j))}>−</button>
                                <input type="number" min="1" step="1" aria-label={"Cantidad de "+p.codigo}
                                    disabled={bloqueado} value={p.cantidad} onFocus={e=>e.target.select()}
                                    onChange={e=>editar(i,"cantidad",Number(e.target.value))}/>
                                <button type="button" aria-label={"Sumar a "+p.codigo} disabled={bloqueado} onClick={()=>editar(i,"cantidad",p.cantidad+1)}>+</button>
                            </div>
                        </td>
                        <td><div className="pos-subtotal">
                            <b>S/ {dinero(p.cantidad*p.precio)}</b>
                            <button type="button" className="pos-remove" disabled={bloqueado}
                                aria-label={"Retirar "+p.codigo} onClick={()=>setProductos(a=>a.filter((_,j)=>i!==j))}>×</button>
                        </div></td>
                    </tr>
                ))}
                {!productos.length && <tr><td colSpan={3} className="pos-empty">Escanea una prenda para comenzar.</td></tr>}
                </tbody>
            </table>
        </div>
    </section>

    <section className="pos-checkout">
        <div><span className="pos-total-label">TOTAL A PAGAR</span><strong className="pos-total-main">S/ {dinero(total)}</strong></div>
        {incierto ? (
            <button type="button" className="pos-confirm" disabled={ocupado} onClick={recuperar}>Verificar operación</button>
        ) : venta ? (
            <button type="button" className="pos-confirm" onClick={nuevaVenta}>Nueva venta</button>
        ) : (
            <button type="button" className="pos-confirm" disabled={bloqueado || !productos.length}
                onClick={()=>{setMensaje("");setModoPago(modoCobroInicial(pagos));setMedioPago(medioCobroInicial(pagos));setCobroVisible(true);}}>
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="17" height="14" rx="3"/><path d="M16 10h6v5h-6a2.5 2.5 0 0 1 0-5z"/></svg> Confirmar cobro
            </button>
        )}
        {!!mensaje && mensaje!=="Producto agregado" && !cobroVisible && <p className="pos-status" role="status">{mensaje}</p>}
    </section>
</>
)}
</div>

{cobroVisible && !venta && !incierto && (
    <div className="pos-overlay">
        <section className="pos-pay" role="dialog" aria-modal="true" aria-label="Confirmar cobro"
            onKeyDown={e=>{
                if(e.key==="Escape" && !ocupado){setCobroVisible(false);}
                if(e.key==="Tab"){
                    const controles=[...e.currentTarget.querySelectorAll("button:not(:disabled),input:not(:disabled),select:not(:disabled)")];
                    const primero=controles[0],ultimo=controles[controles.length-1];
                    if(e.shiftKey && document.activeElement===primero){e.preventDefault();ultimo?.focus();}
                    else if(!e.shiftKey && document.activeElement===ultimo){e.preventDefault();primero?.focus();}
                }
            }}>
            <div className="pos-heading">
                <h2>Confirmar cobro</h2>
                <button type="button" className="pos-secondary" aria-label="Cancelar cobro" disabled={ocupado} onClick={()=>setCobroVisible(false)}>✕</button>
            </div>

            <div className="pos-pay-total"><span>TOTAL A PAGAR</span><strong>S/ {dinero(total)}</strong></div>

            <section className="pos-customer-pay">
                <h3>Datos del cliente <small>(opcional)</small></h3>
                <label className="pos-customer-name">Nombre del cliente
                    <input placeholder="Nombre completo" value={cliente} disabled={bloqueado} onChange={e=>setCliente(e.target.value)}/>
                </label>
                <div className="pos-doc-grid">
                    <label>Tipo
                        <select aria-label="Tipo de documento" value={tipo} disabled={bloqueado} onChange={e=>setTipo(e.target.value)}><option>DNI</option><option>CE</option></select>
                    </label>
                    <label>Número de documento
                        <input placeholder={tipo==="DNI"?"8 dígitos":"Número de CE"} inputMode={tipo==="DNI"?"numeric":"text"} value={documento} disabled={bloqueado} onChange={e=>setDocumento(e.target.value)}/>
                    </label>
                </div>
            </section>

            <section className="pos-payment-card">
                <h3>Medio de pago</h3>
                <label className="pos-main-payment-mode">Tipo de cobro
                    <select aria-label="Tipo de cobro" value={modoPago} disabled={bloqueado} onChange={e=>cambiarModoPago(e.target.value)}>
                        {Object.entries(POS_MEDIOS_COBRO).map(([k,n])=><option value={k} key={k}>{n}</option>)}
                        <option value="mixto">Pago mixto</option>
                    </select>
                </label>
                <div className={"pos-payment-grid"+(modoPago==="mixto"?"":" pos-payment-single")}>
                    {modoPago==="mixto" && <label>Medio a ingresar
                        <select aria-label="Método de pago mixto" value={medioPago} disabled={bloqueado} onChange={e=>setMedioPago(e.target.value)}>
                            {Object.entries(POS_MEDIOS_COBRO).map(([k,n])=><option value={k} key={k}>{n}</option>)}
                        </select>
                    </label>}
                    <label>Importe (S/)
                        <input id="pos-pago-importe" type="number" min="0" step="0.01" inputMode="decimal"
                            value={pagos[medioPago]||""} placeholder="0.00" disabled={bloqueado}
                            onFocus={e=>e.target.select()}
                            onChange={e=>setPagos(a=>({...a,[medioPago]:Number(e.target.value)}))}/>
                    </label>
                </div>
                <div className={"pos-payment-actions"+(modoPago==="mixto"?"":" pos-payment-actions-single")}>
                    <button type="button" className="pos-exact" disabled={bloqueado || total<=0}
                        onClick={()=>setPagos(a=>importeExactoMedio(a,total,medioPago))}>{modoPago==="mixto"?"Completar restante":medioPago==="efectivo"?"Efectivo exacto":"Importe exacto"}</button>
                    {modoPago==="mixto" && <button type="button" className="pos-other-method"
                        disabled={bloqueado || medioMixtoSiguiente(pagos,medioPago)===medioPago}
                        onClick={()=>{setMedioPago(medioMixtoSiguiente(pagos,medioPago));document.getElementById("pos-pago-importe")?.focus();}}>+ Añadir otro medio</button>}
                </div>
                {modoPago==="mixto" && Object.keys(POS_MEDIOS_COBRO).some(k=>Number(pagos[k])>0) && (
                    <div className="pos-pay-summary" aria-label="Pagos ingresados">
                        {Object.keys(POS_MEDIOS_COBRO).filter(k=>Number(pagos[k])>0).map(k=>(
                            <div className={"pos-pay-chip"+(medioPago===k?" pos-pay-chip-active":"")} key={k}>
                                <button type="button" disabled={bloqueado} onClick={()=>{setMedioPago(k);document.getElementById("pos-pago-importe")?.focus();}}>{POS_MEDIOS_COBRO[k]} · S/ {dinero(pagos[k])}</button>
                                <button type="button" aria-label={"Quitar pago "+POS_MEDIOS_COBRO[k]} disabled={bloqueado} onClick={()=>setPagos(a=>({...a,[k]:0}))}>×</button>
                            </div>
                        ))}
                    </div>
                )}
                {modoPago==="mixto" && <p className="pos-mixed-note">Ingresa un importe por medio. Puedes añadir otro o tocar uno ya ingresado para editarlo.</p>}
                {medioPago==="otros" && <p className="pos-mixed-note">Transferencias y otros pagos se registran en Otros.</p>}
            </section>

            <div className="pos-recap">
                <div>Recibido <b>S/ {dinero(recibido)}</b></div>
                <div className="pos-change">
                    <span>{recibido<total?"Falta cobrar":"Vuelto"}</span>
                    <b>S/ {dinero(Math.abs(recibido-total))}</b>
                </div>
            </div>

            <button type="button" className="pos-confirm pos-finish"
                disabled={bloqueado || !productos.length || total<=0 || recibido<total || !Number.isFinite(recibido) || Object.values(pagos).some(p=>!Number.isFinite(p)||p<0)}
                onClick={confirmar}>
                {ocupado?"Procesando...":"Finalizar venta e imprimir"}
            </button>
            <p className="pos-pay-note" role="status">
                {mensaje || (recibido<total?"Completa el importe recibido.":total<=0?"Revisa el importe de la venta.":"Listo para cobrar.")}
            </p>
        </section>
    </div>
)}

<style jsx>{`
/* POS_MAQUETA_APROBADA_V4 */
.pos{min-height:100vh;background:#f0f3f7;color:#16253b;font:16px/1.4 Arial,sans-serif;box-sizing:border-box;width:100%;padding:0 0 18px}
.pos *{box-sizing:border-box}
.pos button,.pos input,.pos select{font:inherit;border-radius:9px}
.pos button{border:1px solid #d9e2eb;background:white;color:#17263d;padding:10px 14px;font-weight:700;cursor:pointer}
.pos button:disabled{opacity:.48;cursor:default}
.pos button:focus-visible,.pos input:focus-visible,.pos select:focus-visible{outline:3px solid #9ac8fa;outline-offset:2px}
.pos input,.pos select{min-width:0;width:100%;padding:12px;border:1px solid #cdd8e4;background:#fff;color:#17263d}
.pos h1,.pos h2,.pos p{margin:0}
.pos h2{font-size:20px;line-height:1.25;font-weight:750;color:#17263d}
.pos-top{max-width:1280px;margin:0 auto;background:#14243b;color:#fff;padding:20px 24px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.pos-brand{display:flex;align-items:center;gap:13px}
.pos-mark{display:grid;place-items:center;background:#f8d9cb;color:#542f30;width:62px;height:56px;border-radius:13px;font-size:24px;font-weight:800}
.pos-brand h1{font-size:22px;letter-spacing:.02em;color:#fff;font-weight:800}
.pos-brand p{color:#c4d3e4;font-size:14px;margin-top:4px}
.pos-session{display:flex;align-items:center;gap:9px;color:#fff;font-size:14px;flex-wrap:wrap}
.pos-session strong{color:#fff}
.pos-dot{width:10px;height:10px;background:#62e2a0;border-radius:50%}
.pos .pos-logout{background:transparent;color:#e8eff8;border-color:#52647b;padding:7px 10px;font-size:12px;margin-left:8px}
.pos-nav{max-width:1280px;margin:auto;background:#fff;border-bottom:1px solid #dce3ea;display:flex;gap:8px;padding:13px 18px;align-items:center;flex-wrap:wrap}
.pos-nav button{display:flex;align-items:center;gap:8px;border-color:transparent;padding:12px 15px}
.pos-nav button span{font-size:21px;line-height:1}
.pos-nav button.pos-active{background:#17263d;color:#fff}
.pos-nav button.pos-tickets{margin-left:auto}
.pos-work{max-width:1280px;margin:auto;padding:18px;display:flex;flex-direction:column;gap:14px}
.pos-scan,.pos-sale,.pos-checkout,.pos-catalog{background:#fff;border:1px solid #dce3ea;border-radius:14px;min-width:0}
.pos-scan{display:flex;align-items:center;gap:13px;padding:16px}
.pos-scan-icon{display:grid;place-items:center;min-width:55px;height:55px;border-radius:10px;color:#214b82;background:#e6eef9;font-size:28px}
.pos-scan label{display:block;flex:1;min-width:0;color:#52647b;font-size:13px;font-weight:750}
.pos-scan input{display:block;font-size:23px;font-weight:700;padding:12px;margin-top:4px;min-height:53px}
.pos .pos-dark{background:#17263d;border-color:#17263d;color:#fff;padding:16px;font-size:16px;align-self:flex-end;min-height:53px}
.pos-sale,.pos-catalog{padding:20px}
.pos-heading{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:16px}
.pos-heading p{color:#61738a;font-size:13px;margin-top:4px}
.pos .pos-secondary{background:#fff;font-size:13px;padding:9px 12px;border:1px solid #d9e2eb}
.pos-last{display:flex;align-items:center;gap:12px;background:#e4f7e9;border:1px solid #b8e7c8;border-radius:10px;padding:17px;margin-bottom:13px;color:#136239}
.pos-last small{display:block;font-size:13px;color:#2f7853}
.pos-last strong{display:block;font-size:21px;line-height:1.25;color:#136239}
.pos-last .pos-check{display:grid;place-items:center;width:45px;height:45px;flex-shrink:0;border-radius:10px;background:#087b4c;color:#fff;font-size:27px;font-weight:700}
.pos-lastqty{margin-left:auto;font-size:30px;color:#136239;white-space:nowrap}
.pos-last-controls{display:flex;align-items:center;gap:12px;margin-left:auto;flex-shrink:0}
.pos-last-price{display:flex;align-items:center;gap:5px;font-weight:700}
.pos .pos-last-price input{width:85px;min-width:0;height:36px;min-height:0;padding:5px 8px;font-size:17px;font-weight:700;color:#136239;background:#fff}
.pos-last-buttons{display:flex;align-items:center;gap:6px}
.pos .pos-last-buttons button{width:36px;min-width:0;height:36px;min-height:0;padding:0;background:#fff;color:#136239;font-size:20px;font-weight:700}
.pos-last-controls+.pos-lastqty{margin-left:12px}
@media(max-width:600px){
.pos-last-controls{gap:4px}
.pos-last-price{gap:2px}
.pos .pos-last-price input{width:58px;height:30px;font-size:14px;padding:3px}
.pos-last-buttons{gap:3px}
.pos .pos-last-buttons button{width:26px;height:30px;font-size:16px}
.pos-last-controls+.pos-lastqty{margin-left:0}
}

.pos-last-empty{background:#f3f6fa;border-color:#e0e7ef;color:#52647b}
.pos-last-empty .pos-check{background:#e6eef9;color:#52647b}
.pos-last-empty strong,.pos-last-empty small{color:#52647b}
.pos-counters{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:15px}
.pos-counters span{padding:9px 11px;border-radius:7px;background:#f1f4f8;color:#52647b;font-size:14px}
.pos-counters b{color:#17263d;font-size:17px}

.pos-table{max-height:46vh;overflow:auto}
.pos-table table{width:100%;border-collapse:collapse;table-layout:fixed;color:#17263d;font-size:15px}
.pos-table th{background:#f1f4f8;color:#52647b;text-align:left;font-size:13px;padding:11px;position:sticky;top:0;z-index:1}
.pos-table th:first-child{width:48%}
.pos-table th:nth-child(2){width:27%}
.pos-table th:last-child{text-align:right;width:25%}
.pos-table td{padding:14px 11px;border-bottom:1px solid #e2e8f0;vertical-align:middle}
.pos-table tr.pos-current{background:#e7f8ee}
.pos-product-name{display:block;color:#17263d;font-size:17px;font-weight:750;overflow-wrap:anywhere}
.pos-code-line{display:block;color:#61738a;font-size:13px;margin:3px 0}
.pos-price-edit{display:flex;flex-direction:column;gap:3px;align-items:flex-start;font-size:13px;color:#52647b;margin-top:6px;min-width:0}
.pos-price-caption{font-size:12px;font-weight:700}
.pos-price-value{display:flex;gap:5px;align-items:center;max-width:100%;font-weight:700;font-size:16px}
.pos .pos-price-edit input{width:140px;max-width:100%;min-height:46px;padding:7px 9px;font-size:20px;font-weight:750;background:#fff;border-color:#b5c4d4;appearance:textfield;-moz-appearance:textfield}
.pos-price-edit input::-webkit-inner-spin-button,.pos-price-edit input::-webkit-outer-spin-button{appearance:none;margin:0}
.pos-price-pendiente .pos-price-caption{color:#9a5b12}
.pos .pos-price-pendiente input{background:#fff8e7;border:2px solid #dca64b;color:#17263d}
.pos-quantity{display:flex;gap:5px;align-items:center}
.pos .pos-quantity button{padding:7px 10px;font-size:19px;line-height:1.3;min-width:37px;background:#fff}
.pos-quantity input{width:52px;min-width:0;text-align:center;font-weight:750;background:transparent;border-color:transparent;padding:6px 1px;font-size:17px;appearance:textfield;-moz-appearance:textfield}
.pos-quantity input::-webkit-inner-spin-button,.pos-quantity input::-webkit-outer-spin-button{appearance:none;margin:0}
.pos-subtotal{display:flex;gap:8px;justify-content:flex-end;align-items:center;white-space:nowrap}
.pos-subtotal b{font-size:16px;color:#17263d}
.pos .pos-remove{color:#64748b;padding:4px 8px;font-size:18px;background:transparent;border-color:transparent}
.pos .pos-empty{text-align:center;color:#61738a;padding:36px 12px}
.pos-checkout{padding:17px 20px;display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;position:sticky;bottom:0;z-index:5}
.pos-total-label{display:block;font-size:12px;font-weight:650;color:#52647b}
.pos-total-main{display:block;font-size:36px;line-height:1.2;color:#17263d;font-weight:800}
.pos .pos-confirm{display:flex;align-items:center;justify-content:center;gap:10px;background:#087b4c;border:1px solid #087b4c;color:#fff;min-height:64px;min-width:235px;padding:15px 24px;font-size:19px;font-weight:750}
.pos-status{width:100%;color:#315c8b;font-size:13px;overflow-wrap:anywhere}
.pos-search{display:block;margin-bottom:14px;min-height:48px}
.tarjetas{display:grid;grid-template-columns:repeat(auto-fill,minmax(155px,1fr));gap:12px;max-height:65vh;overflow:auto;padding:4px}
.pos button.pos-card{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:5px;min-height:135px;text-align:left;padding:12px;min-width:0;font-weight:400;border:1px solid #d9e2eb;border-radius:10px}
.pos .pos-card-code{color:#263a52;font-size:20px;font-weight:800}
.pos-card-name{font-size:15px;color:#17263d;font-weight:750;overflow-wrap:anywhere;line-height:1.3}
.pos .pos-card-price{color:#087b4c;font-size:16px;margin-top:auto}
.pos-card-stock{color:#61738a;font-size:12px}
.pos button.pos-selected{background:#e7f8ee;border:2px solid #9bd4af;padding:11px}
.pos button.pos-latest{background:#c9efda;border:2px solid #07854c;padding:11px;box-shadow:0 0 0 2px #e8f9ed}
.pos-qty-badge{position:absolute;right:7px;top:8px;background:#087b4c;color:#fff;border-radius:6px;padding:3px 6px;font-weight:700;font-size:12px}
.pos-overlay{position:fixed;inset:0;z-index:10000;background:rgba(12,23,41,.58);display:grid;place-items:center;padding:16px}
.pos-pay{background:#fff;color:#17263d;width:min(560px,100%);max-height:90vh;overflow:auto;border-radius:16px;padding:20px;box-shadow:0 20px 55px #11182744}
.pos-pay .pos-heading{margin-bottom:14px}
.pos-pay .pos-heading h2{font-size:23px}
.pos-pay-total{background:#17263d;color:#fff;border-radius:11px;padding:16px;margin-bottom:12px}
.pos-pay-total span{display:block;color:#c4d3e4;font-size:12px;font-weight:700}
.pos-pay-total strong{display:block;font-size:37px;color:#8becb3;line-height:1.2;margin-top:5px}
.pos-customer-pay,.pos-payment-card{border:1px solid #dce3ea;border-radius:10px;padding:12px;margin-top:10px;background:#fff}
.pos-customer-pay h3,.pos-payment-card h3{font-size:15px;margin:0 0 9px;color:#17263d;font-weight:750}
.pos-customer-pay h3 small{font-size:12px;font-weight:400;color:#61738a}
.pos-customer-pay label,.pos-payment-card label{display:block;font-size:13px;color:#52647b;font-weight:700;min-width:0}
.pos-customer-pay input,.pos-customer-pay select,.pos-payment-card input,.pos-payment-card select{display:block;margin-top:4px;padding:9px 10px;min-height:44px;font-size:16px}
.pos-customer-name{margin-bottom:8px}
.pos-doc-grid{display:grid;grid-template-columns:90px minmax(0,1fr);gap:8px}
.pos-main-payment-mode{margin-bottom:9px}
.pos-payment-grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:9px}
.pos-payment-grid.pos-payment-single{grid-template-columns:minmax(0,1fr)}
.pos-payment-actions{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:8px}
.pos-payment-actions-single{grid-template-columns:1fr}
.pos .pos-payment-actions .pos-exact{margin-top:0}
.pos .pos-other-method{font-size:13px;min-height:39px;padding:8px;color:#17643c;background:#eef8f0;border-color:#b8d9c5}
.pos-payment-card select{font-size:15px;font-weight:700}
.pos-payment-card input{font-size:22px;font-weight:750}
.pos .pos-exact{display:block;width:100%;background:#e7f4ff;color:#1a436d;border-color:#b9d8f4;margin-top:8px;font-size:14px;min-height:39px;padding:8px}
.pos-pay-summary{display:flex;flex-wrap:wrap;gap:5px;margin-top:9px}
.pos-pay-chip{display:flex;align-items:center;border:1px solid #d6e4db;background:#f2f8f4;border-radius:7px;max-width:100%}
.pos-pay-chip-active{border-color:#83bd9b;background:#e7f8ee}
.pos .pos-pay-chip button{border:0;background:transparent;color:#17643c;font-size:12px;padding:7px 8px;min-height:32px;overflow-wrap:anywhere}
.pos .pos-pay-chip button:last-child{border-left:1px solid #c8ded0;border-radius:0 6px 6px 0;font-size:17px;line-height:1}
.pos .pos-mixed-note{font-size:12px;color:#61738a;margin:8px 0 0;line-height:1.35}
.pos-recap{margin:18px 0;display:grid;gap:10px;font-size:15px;color:#52647a}
.pos-recap>div{display:flex;justify-content:space-between;gap:10px}
.pos-recap b{color:#17263d}
.pos-recap .pos-change{padding-top:11px;border-top:1px solid #dce3ea;font-weight:700;color:#087b4c}
.pos-change b{color:#087b4c}
.pos .pos-finish{width:100%;min-width:0}
.pos-pay-note{font-size:13px;color:#5d7084;margin-top:10px!important;overflow-wrap:anywhere}
@media(max-width:600px){
    .pos-top{padding:14px 12px}.pos-mark{width:45px;height:45px;font-size:19px}.pos-brand h1{font-size:17px}
    .pos-nav{padding:8px;gap:3px}.pos-nav button{padding:9px 7px;font-size:12px}.pos-nav button.pos-tickets{margin-left:0}
    .pos-work{padding:9px;gap:9px}.pos-scan,.pos-sale,.pos-catalog{padding:12px}
    .pos-scan-icon{display:none}.pos-scan input{font-size:16px}.pos .pos-dark{padding:10px;font-size:14px}
    .pos-last{padding:11px}.pos-last strong{font-size:15px}.pos-lastqty{font-size:23px}.pos-last .pos-check{width:32px;height:32px;font-size:19px}

    .pos-table th:first-child{width:43%}.pos-table th:nth-child(2){width:30%}.pos-table th:last-child{width:27%}
    .pos-table td,.pos-table th{padding:9px 5px}.pos-product-name{font-size:13px}.pos-code-line{font-size:11px}.pos .pos-price-edit input{width:112px;min-height:44px;font-size:18px;padding:6px}.pos-price-value{width:100%}.pos-price-caption{font-size:11px}
    .pos-quantity{gap:1px}.pos .pos-quantity button{min-width:27px;padding:5px;font-size:15px}.pos-quantity input{width:33px;font-size:14px}
    .pos-subtotal{flex-direction:column;gap:1px;align-items:flex-end}.pos-subtotal b{font-size:13px}
    .pos-checkout{padding:12px;gap:8px}.pos-total-main{font-size:26px}.pos .pos-confirm{min-width:0;font-size:14px;min-height:49px;padding:11px}
    .pos-pay{padding:14px;max-height:92vh;max-height:92dvh}.pos-pay-total strong{font-size:30px}
    .pos-customer-pay,.pos-payment-card{padding:10px}.pos-payment-grid{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr)}
    .pos-payment-card select{font-size:14px}.pos-payment-card input{font-size:20px}
    .tarjetas{grid-template-columns:repeat(2,minmax(0,1fr))}
}



/* POS_ACABADO_PROFESIONAL_V5 */

.pos {
    font-family:Inter,system-ui,-apple-system,
        "Segoe UI",Arial,sans-serif;
    background:#eef2f6;
    color:#17263d;
}

.pos-top {
    padding:22px 26px;
    background:#14243b;
    border-radius:16px 16px 0 0;
}

.pos-brand {
    gap:14px;
}

.pos-mark {
    width:58px;
    height:58px;
    border-radius:15px;
    background:#f9dbce;
    color:#603736;
    font-size:25px;
    font-weight:800;
}

.pos-brand h1 {
    font-size:22px;
    font-weight:750;
    letter-spacing:0;
}

.pos-brand p {
    font-size:14px;
    color:#bac7d9;
    margin-top:4px;
}

.pos-nav {
    padding:12px 20px;
    gap:10px;
}

.pos-nav button {
    min-height:46px;
    padding:12px 16px;
    border-radius:10px;
    font-size:15px;
    font-weight:650;
}

.pos-nav svg {
    flex-shrink:0;
}

.pos-nav button:not(.pos-active):hover {
    background:#eef3f8;
}

.pos-work {
    padding:18px;
    gap:14px;
}

.pos-scan,
.pos-sale,
.pos-checkout,
.pos-catalog {
    border-radius:15px;
    border:1px solid #d6dee8;
    box-shadow:0 2px 6px #14243b05;
}

.pos-scan {
    padding:18px;
}

.pos-scan input {
    font-size:21px;
    min-height:55px;
    border-radius:10px;
}

.pos-scan label {
    font-size:13px;
    font-weight:700;
}

.pos .pos-dark {
    border-radius:10px;
    padding:15px 22px;
}

.pos-sale {
    padding:20px;
}

.pos-sale h2 {
    font-size:21px;
    font-weight:700;
}

.pos .pos-secondary {
    border-radius:9px;
    padding:10px 13px;
}

.pos-last {
    border-radius:12px;
    gap:13px;
    padding:17px;
    background:#e2f6e9;
}

.pos-last .pos-check {
    width:45px;
    height:45px;
    font-size:28px;
    border-radius:11px;
}

.pos-last strong {
    font-size:19px;
    font-weight:700;
}

.pos-last small {
    font-size:12px;
    letter-spacing:.01em;
}

.pos-lastqty {
    font-size:30px;
}

.pos-last-empty {
    background:#f3f6fa;
}

.pos-counters span {
    padding:10px 13px;
    border-radius:8px;
}

.pos-client input,
.pos-client select {
    border-radius:10px;
    min-height:48px;
}

.pos-table th {
    font-size:13px;
    padding:13px 11px;
    font-weight:650;
}

.pos-table td {
    padding:19px 11px;
}

.pos-product-name {
    font-size:17px;
    font-weight:700;
}

.pos-quantity button {
    border-radius:8px;
    min-height:42px;
}

.pos-current {
    background:#e6f7ee;
}

.pos-total-main {
    font-size:37px;
    letter-spacing:-.03em;
}

.pos .pos-confirm {
    background:#087a4e;
    border-radius:12px;
    font-weight:700;
    min-height:65px;
}

.pos .pos-confirm:not(:disabled):hover {
    background:#06663f;
}

.pos-pay {
    border-radius:20px;
    padding:24px;
}

.pos-pay-total {
    border-radius:13px;
    padding:20px;
}

.pos-pay-total strong {
    font-size:37px;
}

.pos-pay-note {
    color:#52647b;
}

@media(min-width:601px) {

    .pos {
        padding-top:18px;
    }

    .pos-top,
    .pos-nav,
    .pos-work {
        max-width:1240px;
    }
}

@media(max-width:600px) {

    .pos-top {
        border-radius:0;
        padding:18px 15px;
        gap:17px;
    }

    .pos-brand {
        gap:12px;
    }

    .pos-mark {
        width:50px;
        height:50px;
        font-size:23px;
        flex-shrink:0;
    }

    .pos-brand h1 {
        font-size:17px;
    }

    .pos-brand p {
        font-size:12px;
    }

    .pos-session {
        width:100%;
        font-size:13px;
    }

    .pos-logout {
        margin-left:auto;
    }

    .pos-nav {
        display:grid;
        grid-template-columns:1fr 1fr;
        padding:12px;
        gap:7px;
    }

    .pos-nav button {
        width:100%;
        min-height:44px;
        font-size:14px;
        padding:10px 12px;
        justify-content:flex-start;
        gap:9px;
    }

    .pos-nav button.pos-tickets {
        margin-left:0;
    }

    .pos-work {
        padding:10px;
        gap:12px;
    }

    .pos-scan {
        padding:14px;
        gap:9px;
    }

    .pos-scan input {
        font-size:17px;
        min-height:49px;
    }

    .pos-scan label {
        font-size:11px;
    }

    .pos .pos-dark {
        min-height:49px;
        padding:10px 13px;
        font-size:14px;
    }

    .pos-sale {
        padding:13px;
    }

    .pos-sale h2 {
        font-size:18px;
    }

    .pos-heading {
        gap:6px;
    }

    .pos .pos-secondary {
        font-size:11px;
        padding:9px;
    }

    .pos-last {
        padding:14px 10px;
        gap:9px;
    }

    .pos-last small {
        font-size:10px;
    }

    .pos-last strong {
        font-size:15px;
    }

    .pos-last .pos-check {
        width:36px;
        height:36px;
        font-size:23px;
    }

    .pos-lastqty {
        font-size:24px;
    }

    .pos-counters span {
        font-size:13px;
        padding:9px 10px;
    }

    .pos-client {
        gap:8px;
        grid-template-columns:minmax(0,1fr) 80px;
    }

    .pos-client input {
        font-size:16px;
    }

    .pos-client input:last-child {
        grid-column:1/-1;
    }

    .pos-table {
        max-height:46vh;
    }

    .pos-table th {
        font-size:11px;
        padding:10px 5px;
    }

    .pos-table th:first-child {
        width:42%;
    }

    .pos-table th:nth-child(2) {
        width:34%;
    }

    .pos-table th:last-child {
        width:24%;
    }

    .pos-table td {
        padding:15px 5px;
    }

    .pos-product-name {
        font-size:14px;
    }

    .pos-code-line {
        font-size:11px;
    }

    .pos .pos-quantity button {
        min-width:27px;
        min-height:35px;
        padding:5px;
        font-size:17px;
    }

    .pos-quantity input {
        width:28px;
        font-size:15px;
    }

    .pos-subtotal b {
        white-space:normal;
        text-align:right;
        font-size:14px;
    }

    .pos-checkout {
        padding:14px;
        flex-wrap:nowrap;
    }

    .pos-total-label {
        font-size:11px;
    }

    .pos-total-main {
        font-size:27px;
    }

    .pos-checkout .pos-confirm {
        padding:12px;
        min-height:59px;
        font-size:14px;
        flex-direction:column;
        gap:4px;
        border-radius:11px;
    }

    .pos-pay {
        padding:18px;
    }

    .pos-pay-total strong {
        font-size:33px;
    }

    .pos-pay .pos-confirm {
        font-size:16px;
    }

    .pos-checkout:has(.pos-status) {
        flex-wrap:wrap;
    }
}


`}</style>
        </main>
    );
}
