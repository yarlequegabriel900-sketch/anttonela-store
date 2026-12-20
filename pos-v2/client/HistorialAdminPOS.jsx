"use client";

import { useState, useRef, useEffect } from "react";
import {abrirVentanaReporteA4,prepararReporteA4,mostrarReporteA4} from "./reporte-a4.mjs";
import CajaCentralPOS from "./CajaCentralPOS";
import { imprimirVentaAutomatica } from "../printing/auto-print.mjs";

const moneda = new Intl.NumberFormat("es-PE", {
    style:"currency",
    currency:"PEN"
});

function fechaLima() {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone:"America/Lima",
        year:"numeric",
        month:"2-digit",
        day:"2-digit"
    }).format(new Date());
}

export default function HistorialAdminPOS({usuario,api}) {

    const [fecha,setFecha] = useState(fechaLima);
    const [vendedor,setVendedor] = useState("");
    const [resultado,setResultado] = useState(null);
    const [ocupado,setOcupado] = useState(false);
    const [error,setError] = useState("");
    const [pagina,setPagina] = useState(0);
    const [vistaCentral,setVistaCentral]=useState(false);

    // POS_REPORTE_A4_V1: fetch a fresh, complete report, independent of the visible page.
    const [generandoReporte,setGenerandoReporte] = useState(false);
    const bloqueoReporte=useRef(false);
    const ventanasReporte=useRef(new Set());
    useEffect(()=>()=>{
        for(const ventana of ventanasReporte.current) {
            try { if(!ventana.closed) ventana.close(); } catch {}
        }
        ventanasReporte.current.clear();
    },[]);

    async function imprimirReporte() {
        if(usuario?.rol!=="ADMIN" || ocupado || bloqueoReporte.current || !fecha) return;
        const fechaElegida=fecha, cajaElegida=vendedor || null;
        let ventana;
        bloqueoReporte.current=true;
        setGenerandoReporte(true);
        setError("");
        try {
            ventana=abrirVentanaReporteA4();
            ventanasReporte.current.add(ventana);
            const r=await api.consultarHistorial({
                desde:fechaElegida,hasta:fechaElegida,
                vendedor:cajaElegida,reporteA4:true
            });
            const reporte=prepararReporteA4(r,fechaElegida,cajaElegida);
            mostrarReporteA4(ventana,reporte,usuario.vendedor);
        } catch(e) {
            if(ventana && !ventana.closed) ventana.close();
            ventanasReporte.current.delete(ventana);
            setError(e.message || "No se pudo generar el reporte A4.");
        } finally {
            bloqueoReporte.current=false;
            setGenerandoReporte(false);
        }
    }

    const [imprimiendo,setImprimiendo] = useState(null);
    const [estadoImpresion,setEstadoImpresion] = useState("");
    const bloqueoImpresion = useRef(false);

    const limite = 50;

    async function reimprimirTicket(venta) {

        if (
            usuario?.rol !== "ADMIN" ||
            bloqueoImpresion.current ||
            !venta?.idOperacion
        ) return;

        bloqueoImpresion.current = true;
        setImprimiendo(venta.idOperacion);
        setEstadoImpresion("Recuperando venta original...");

        try {

            const detalle = await api.obtenerReimpresion(
                venta.idOperacion
            );

            if (
                !detalle ||
                detalle.ok === false ||
                String(detalle.numero) !== String(venta.numero) ||
                !Array.isArray(detalle.productos) ||
                !detalle.productos.length
            ) {
                throw new Error("Ticket original no disponible");
            }

            if (!window.confirm(
                "Reimprimir ticket "+detalle.numero+"?"
            )) {
                setEstadoImpresion("Impresion cancelada.");
                return;
            }

            const respuesta = await imprimirVentaAutomatica(
                {
                    ...detalle,
                    ok:true,
                    duplicada:false
                },
                {
                    reimpresion:true,
                    estado:setEstadoImpresion
                }
            );

            if (respuesta?.ok !== true || respuesta.omitida) {
                throw new Error("Epson no confirmo el envio");
            }

            setEstadoImpresion(
                "ENVIO CONFIRMADO POR EPSON: "+detalle.numero
            );

        } catch(e) {

            const mensaje = "ERROR DE REIMPRESION: "+e.message;

            setEstadoImpresion(mensaje);
            window.alert(mensaje);

        } finally {

            bloqueoImpresion.current = false;
            setImprimiendo(null);
        }
    }

    async function consultar() {
        if (usuario?.rol !== "ADMIN" || ocupado) return;

        setOcupado(true);
        setError("");
        setResultado(null);
        setPagina(0);

        try {
            const ventas = [];
            let offset = 0;
            let cantidad = null;
            let total = 0;

            while (true) {
                const r = await api.consultarHistorial({
                    desde:fecha,
                    hasta:fecha,
                    vendedor:vendedor.trim() || null,
                    limite:200,
                    offset
                });

                if (!Array.isArray(r.ventas)) {
                    throw new Error("Respuesta de historial invalida");
                }

                if (cantidad === null) {
                    cantidad = Number(r.cantidad);
                    total = Number(r.total);

                    if (!Number.isSafeInteger(cantidad) ||
                        cantidad < 0 || !Number.isFinite(total)) {
                        throw new Error("Totales invalidos");
                    }
                }

                if (Number(r.cantidad) !== cantidad ||
                    Number(r.total) !== total) {
                    throw new Error("Las ventas cambiaron. Consulte nuevamente.");
                }

                ventas.push(...r.ventas);
                offset += r.ventas.length;

                if (offset >= cantidad) break;

                if (!r.ventas.length || offset > 50000) {
                    throw new Error("No se pudo completar el reporte");
                }
            }

            const ids = new Set(ventas.map(v=>v.idOperacion));

            if (ventas.length !== cantidad ||
                ids.size !== cantidad) {
                throw new Error("Reporte inconsistente. Consulte nuevamente.");
            }

            setResultado({
                fecha,
                vendedor:vendedor.trim(),
                cantidad,
                total,
                ventas
            });

        } catch(e) {
            setError(e.message || "Error consultando historial");
        } finally {
            setOcupado(false);
        }
    }

    if (usuario?.rol !== "ADMIN") {
        return <p>Acceso exclusivo del administrador.</p>;
    }
    if(vistaCentral) return <CajaCentralPOS usuario={usuario} api={api} onVolver={()=>setVistaCentral(false)}/>;

    const filas = resultado?.ventas.slice(
        pagina*limite,
        (pagina+1)*limite
    ) || [];

    function tabla(ventas,conAcciones=false) {
        return (
            <table className="pos-tabla">
                <thead>
                    <tr>
                        <th>Venta</th>
                        <th>Fecha y hora</th>
                        <th>Cajero</th>
                        <th>Cliente</th>
                        <th>Total</th>
                        {conAcciones && <th>Ticket Epson</th>}
                    </tr>
                </thead>
                <tbody>
                    {ventas.map(v=>(
                        <tr key={v.idOperacion}>
                            <td>{v.numero}</td>
                            <td>{v.fecha}</td>
                            <td>{v.vendedor}</td>
                            <td>{v.nombreCliente || "GENERAL"}</td>
                            <td>{moneda.format(Number(v.total))}</td>

                            {conAcciones && (
                                <td>
                                    <button
                                        type="button"
                                        disabled={Boolean(imprimiendo) || ocupado}
                                        onClick={()=>reimprimirTicket(v)}
                                    >
                                        {imprimiendo === v.idOperacion
                                            ? "ENVIANDO..."
                                            : "REIMPRIMIR TICKET"}
                                    </button>
                                </td>
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
        );
    }

    return (
        <section className="pos-historial">
            <style>{`
                .pos-historial {
                    padding:24px;
                    font-family:Arial,sans-serif;
                    color:#222;
                }

                .pos-filtros {
                    display:flex;
                    flex-wrap:wrap;
                    gap:12px;
                    align-items:end;
                    margin-bottom:24px;
                }

                .pos-filtros input,
                .pos-filtros select,
                .pos-historial button {
                    padding:12px;
                    border:1px solid #ccc;
                    border-radius:6px;
                }

                .pos-historial button {
                    background:#873956;
                    color:white;
                    cursor:pointer;
                }

                .pos-resumen {
                    display:flex;
                    flex-wrap:wrap;
                    gap:32px;
                    padding:20px;
                    background:#f5edf0;
                    margin-bottom:20px;
                }

                .pos-tabla {
                    width:100%;
                    border-collapse:collapse;
                    font-size:13px;
                }

                .pos-tabla td,
                .pos-tabla th {
                    border:1px solid #ccc;
                    padding:9px;
                    text-align:left;
                }

                .pos-tabla th {
                    background:#eee;
                }

                .pos-tabla td:last-child {
                    text-align:right;
                    font-weight:bold;
                }


            `}</style>

            <div className="pos-no-imprimir">
                <h1>Historial de ventas</h1>
                <button type="button" style={{background:"#15243b",color:"white",margin:"10px 0"}} disabled={ocupado||generandoReporte} onClick={()=>setVistaCentral(true)}>CAJA CENTRAL · APERTURA Y CIERRE</button>

                <p>Administracion | Prendas Anttonela</p>

                <div className="pos-filtros">
                    <label>
                        Fecha<br/>
                        <input
                            type="date"
                            value={fecha}
                            disabled={ocupado || generandoReporte}
                            onChange={e=>{setFecha(e.target.value);setResultado(null);setPagina(0);}}
                        />
                    </label>

                    <label>
                        Cajero<br/>
                        <select
                            aria-label="Caja del reporte"
                            value={vendedor}
                            disabled={ocupado || generandoReporte}
                            onChange={e=>{setVendedor(e.target.value);setResultado(null);setPagina(0);}}
                        >
                            <option value="">Todas las cajas</option>
                            <option value="CAJA-1">CAJA-1</option>
                            <option value="CAJA-2">CAJA-2</option>
                            <option value="CAJA-3">CAJA-3</option>
                        </select>
                    </label>

                    <button
                        disabled={ocupado || !fecha}
                        onClick={consultar}
                    >
                        {ocupado ? "CONSULTANDO..." : "CONSULTAR"}
                    </button>

                    <button
                        disabled={ocupado || generandoReporte || !fecha}
                        onClick={imprimirReporte}
                    >
                        {generandoReporte ? "GENERANDO..." : "IMPRIMIR REPORTE A4"}
                    </button>
                </div>

                {error && <p role="alert">{error}</p>}

                {estadoImpresion && (
                    <p role="status" style={{
                        padding:14,
                        background:"#e2e8f0",
                        fontWeight:"bold"
                    }}>
                        {estadoImpresion}
                    </p>
                )}

                {resultado && (
                    <>
                        <div className="pos-resumen">
                            <div>
                                Fecha: {resultado.fecha}
                            </div>

                            <div>
                                Ventas: {resultado.cantidad}
                            </div>

                            <div>
                                <strong>
                                    Total: {moneda.format(resultado.total)}
                                </strong>
                            </div>
                        </div>

                        {tabla(filas,true)}

                        <div style={{
                            display:"flex",
                            gap:12,
                            marginTop:16
                        }}>
                            <button
                                disabled={pagina===0}
                                onClick={()=>setPagina(p=>p-1)}
                            >
                                Anterior
                            </button>

                            <span>Pagina {pagina+1}</span>

                            <button
                                disabled={
                                    (pagina+1)*limite >= resultado.cantidad
                                }
                                onClick={()=>setPagina(p=>p+1)}
                            >
                                Siguiente
                            </button>
                        </div>
                    </>
                )}
            </div>


        </section>
    );
}
