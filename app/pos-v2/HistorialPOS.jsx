"use client";

import {useState,useRef} from "react";
import {prepararTextoTicketEpsonTiendaV1} from "../../pos-v2/printing/ticket-epson.mjs";
import {imprimirTicketEpsonTiendaV1} from "../../pos-v2/printing/epson-transport.mjs";

export default function HistorialPOS({cliente,onCerrar}) {

    const hoy = new Intl.DateTimeFormat("en-CA",{
        timeZone:"America/Lima",
        year:"numeric",
        month:"2-digit",
        day:"2-digit"
    }).format(new Date());

    const [desde,setDesde] = useState(hoy);
    const [hasta,setHasta] = useState(hoy);
    const [ventas,setVentas] = useState([]);
    const [cantidad,setCantidad] = useState(0);
    const [total,setTotal] = useState(0);
    const [mensaje,setMensaje] = useState("");
    const [cargando,setCargando] = useState(false);
    const [detalle,setDetalle] = useState(null);
    const [imprimiendo,setImprimiendo] = useState(false);
    const [estadoImpresion,setEstadoImpresion] = useState("");
    const bloqueoImpresion = useRef(false);

    function reimprimir() {

        if(!detalle || bloqueoImpresion.current) return;

        if(!window.epson?.ePOSDevice) {
            setEstadoImpresion("SDK Epson no disponible.");
            return;
        }

        if(!window.confirm(
            "Imprimir ticket de PRUEBA "+detalle.numero+"?"
        )) return;

        bloqueoImpresion.current = true;
        setImprimiendo(true);
        setEstadoImpresion("Enviando ticket a Epson...");

        try {

            const texto = prepararTextoTicketEpsonTiendaV1({
                ...detalle,
                duplicada:false
            });

            imprimirTicketEpsonTiendaV1(
                texto,
                (...resultado)=>{
                    bloqueoImpresion.current = false;
                    setImprimiendo(false);
                    setEstadoImpresion(
                        "Respuesta Epson: "+
                        resultado.map(String).join(" ")
                    );
                },
                {}
            );

        } catch(e) {

            bloqueoImpresion.current = false;
            setImprimiendo(false);
            setEstadoImpresion(e.message);
        }
    }
    const [offset,setOffset] = useState(0);

    const dinero = n => Number(n || 0).toFixed(2);

    async function consultar(pagina=0) {

        if(cargando) return;

        setCargando(true);
        setMensaje("");
        setDetalle(null);

        try {

            const r = await cliente.consultarHistorial({
                desde,hasta,limite:50,offset:pagina
            });

            setVentas(r.ventas || []);
            setCantidad(Number(r.cantidad || 0));
            setTotal(Number(r.total || 0));
            setOffset(pagina);

        } catch(e) {

            setMensaje(e.message);

        } finally {

            setCargando(false);
        }
    }

    async function recuperar(id) {

        if(cargando) return;

        setCargando(true);
        setMensaje("");

        try {

            const r = await cliente.obtenerReimpresion(id);
            setDetalle(r);

        } catch(e) {

            setMensaje(e.message);

        } finally {

            setCargando(false);
        }
    }

    return (
        <div className="fondo">
            <div className="ventana">

                <header>
                    <strong>HISTORIAL DE VENTAS</strong>
                    <button onClick={onCerrar}>CERRAR</button>
                </header>

                <div className="filtros">
                    <label>Desde
                        <input type="date" value={desde}
                            onChange={e=>setDesde(e.target.value)}/>
                    </label>

                    <label>Hasta
                        <input type="date" value={hasta}
                            onChange={e=>setHasta(e.target.value)}/>
                    </label>

                    <button disabled={cargando}
                        onClick={()=>consultar(0)}>
                        CONSULTAR
                    </button>
                </div>

                <div className="resumen">
                    <span>VENTAS: {cantidad}</span>
                    <strong>TOTAL: S/ {dinero(total)}</strong>
                </div>

                <p role="status">
                    {cargando?"Consultando...":mensaje}
                </p>

                <div className="tabla">
                    <table>
                        <thead>
                            <tr>
                                <th>Operacion</th>
                                <th>Fecha</th>
                                <th>Vendedor</th>
                                <th>Cliente</th>
                                <th>Total</th>
                                <th>Accion</th>
                            </tr>
                        </thead>

                        <tbody>
                            {ventas.map(v=>(
                                <tr key={v.idOperacion}>
                                    <td>{v.numero}</td>
                                    <td>{v.fecha}</td>
                                    <td>{v.vendedor}</td>
                                    <td>{v.nombreCliente || "GENERAL"}</td>
                                    <td>S/ {dinero(v.total)}</td>
                                    <td>
                                        <button disabled={cargando}
                                            onClick={()=>recuperar(v.idOperacion)}>
                                            VER TICKET
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="filtros">
                    <button disabled={cargando || offset===0}
                        onClick={()=>consultar(offset-50)}>
                        ANTERIOR
                    </button>

                    <button disabled={cargando || offset+50>=cantidad}
                        onClick={()=>consultar(offset+50)}>
                        SIGUIENTE
                    </button>
                </div>

                {detalle && (
                    <div className="detalle">
                        <h3>VENTA {detalle.numero}</h3>
                        <p>{detalle.fecha}</p>

                        {(detalle.productos || []).map((p,i)=>(
                            <p key={i}>
                                {p.codigo} - {p.descripcion}
                                {" | "}{p.cantidad}
                                {" | S/ "}{dinero(p.subtotal)}
                            </p>
                        ))}

                        <h3>TOTAL S/ {dinero(detalle.total)}</h3>

                        <button
    disabled={imprimiendo}
    onClick={reimprimir}
>
    {imprimiendo?"ENVIANDO...":"REIMPRIMIR TICKET"}
</button>

<p role="status">{estadoImpresion}</p>
                    </div>
                )}

            </div>

            <style jsx>{`
                .fondo {
                    position:fixed;
                    inset:0;
                    z-index:9999;
                    background:rgba(15,23,42,.65);
                    display:flex;
                    align-items:center;
                    justify-content:center;
                    padding:15px;
                }

                .ventana {
                    width:1100px;
                    max-width:100%;
                    max-height:90vh;
                    overflow:auto;
                    background:white;
                    color:#0f172a;
                    border-radius:12px;
                    padding:18px;
                    box-sizing:border-box;
                }

                header,.resumen,.filtros {
                    display:flex;
                    align-items:center;
                    justify-content:space-between;
                    flex-wrap:wrap;
                    gap:12px;
                    margin-bottom:15px;
                }

                header {
                    background:#0f172a;
                    color:white;
                    padding:14px;
                    border-radius:8px;
                }

                button,input {
                    padding:10px;
                    border:1px solid #cbd5e1;
                    border-radius:6px;
                }

                button {
                    background:#1d4ed8;
                    color:white;
                    font-weight:bold;
                    cursor:pointer;
                }

                button:disabled {opacity:.45;}

                label {
                    display:grid;
                    gap:5px;
                    font-size:13px;
                }

                .resumen {
                    background:#e2e8f0;
                    padding:14px;
                    border-radius:8px;
                }

                .tabla {overflow:auto;}

                table {
                    width:100%;
                    border-collapse:collapse;
                    font-size:13px;
                }

                th,td {
                    padding:10px;
                    border-bottom:1px solid #e2e8f0;
                    text-align:left;
                }

                .detalle {
                    background:#f1f5f9;
                    padding:16px;
                    border-radius:8px;
                }
            `}</style>
        </div>
    );
}
