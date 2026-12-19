"use client";
import {conectarInventarioRealtime} from "../../pos-v2/client/realtime.mjs";
import {imprimirVentaAutomatica} from "../../pos-v2/printing/auto-print.mjs";
import AccesoPOS from "../../pos-v2/client/AccesoPOS";
import HistorialAdminPOS from "../../pos-v2/client/HistorialAdminPOS";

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
    const [catalogoVisible,setCatalogoVisible] = useState(true);
    const [historialVisible,setHistorialVisible] = useState(false);
    const [clienteHistorial,setClienteHistorial] = useState(null);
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

    const catalogoPiloto=cacheCatalogo.current.buscar(
        consultaCatalogo,100
    );
    const [productos,setProductos] = useState([]);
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

    return (
        <main className="pos">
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
                <span>TIENDA FISICA | POS 2.0 | PILOTO</span>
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
    {usuario.rol === "ADMIN" && (<button
        type="button"
        onClick={async()=>{
            try {
                setClienteHistorial(await api());
                setHistorialVisible(true);
            } catch(e) {
                alert(e.message);
            }
        }}
    >
        HISTORIAL DE VENTAS
    </button>)}

    {usuario.rol === "ADMIN" && historialVisible && clienteHistorial && (
    <section>
        <button onClick={()=>setHistorialVisible(false)}>
            CERRAR HISTORIAL
        </button>
        <HistorialAdminPOS
            usuario={usuario}
            api={clienteHistorial}
        />
    </section>
)}
    <span>CAJA 01 | ENTORNO PILOTO</span>
    <button onClick={()=>setCatalogoVisible(v=>!v)}>
        {catalogoVisible?"CAJA RAPIDA":"MOSTRAR CATALOGO"}
    </button>
</div>

<div className={"distribucion "+(!catalogoVisible?"rapida":"")}>

{catalogoVisible && (
    <aside className="catalogo">
        <h2>Catalogo visual</h2>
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
                        className="producto"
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
                    </button>
                ))
            }
        </div>
    </aside>
)}

<section className="panel">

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

                <form onSubmit={agregar} className="fila">
                    <input
                        ref={entrada}
                        placeholder="Escanear o ingresar codigo"
                        value={codigo}
                        disabled={bloqueado}
                        onChange={e=>setCodigo(e.target.value)}
                    />

                    <button disabled={bloqueado}>
                        AGREGAR
                    </button>
                </form>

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
                                <tr key={p.codigo}>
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
<section className="panel cobro">
    <h2>Resumen de cobro</h2>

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
                                value={pagos[p] || ""} placeholder="0.00" onFocus={e=>e.target.select()}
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
                    {ocupado?"PROCESANDO...":"CONFIRMAR COBRO"}
                </button>

                {incierto && (
                    <button disabled={ocupado} onClick={recuperar}>
                        VERIFICAR OPERACION
                    </button>
                )}

                {venta && (
                    <button onClick={nuevaVenta}>
                        NUEVA VENTA
                    </button>
                )}

                <p role="status">{mensaje}</p>

            </section>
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
`}</style>
        </main>
    );
}
