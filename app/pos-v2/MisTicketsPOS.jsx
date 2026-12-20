"use client";

import {useState,useRef,useEffect,useCallback} from "react";
import {imprimirVentaAutomatica} from "../../pos-v2/printing/auto-print.mjs";

function hoyLima() {
    const partes = new Intl.DateTimeFormat("en-CA",{
        timeZone:"America/Lima",
        year:"numeric",
        month:"2-digit",
        day:"2-digit"
    }).formatToParts(new Date());

    const valor = tipo =>
        partes.find(p=>p.type===tipo)?.value;

    return [valor("year"),valor("month"),valor("day")].join("-");
}

const dinero = n => Number(n || 0).toFixed(2);

export default function MisTicketsPOS({usuario,api,onCerrar}) {

    const [fecha,setFecha] = useState(hoyLima);
    const [ventas,setVentas] = useState([]);
    const [cantidad,setCantidad] = useState(0);
    const [offset,setOffset] = useState(0);
    const [busqueda,setBusqueda] = useState("");
    const [ocupado,setOcupado] = useState(false);
    const [imprimiendo,setImprimiendo] = useState(null);
    const [mensaje,setMensaje] = useState("");

    const lock = useRef(false);

    const consultar = useCallback(async(pagina=0)=>{

        if (lock.current || !fecha) return;

        lock.current = true;
        setOcupado(true);
        setMensaje("Consultando tickets...");

        try {

            const r = await api.listarMisTickets(
                fecha,pagina
            );

            setVentas(r.ventas || []);
            setCantidad(Number(r.cantidad || 0));
            setOffset(pagina);
            setMensaje("");

        } catch(e) {
            setVentas([]);
            setCantidad(0);
            setMensaje(e.message);
        } finally {
            lock.current = false;
            setOcupado(false);
        }

    },[fecha,api]);

    useEffect(()=>{
        void consultar(0);
    },[consultar]);

    async function imprimir(v) {

        if (lock.current) return;

        if (!window.confirm(
            "Reimprimir ticket "+v.numero+"?"
        )) return;

        lock.current = true;
        setImprimiendo(v.idOperacion);
        setMensaje("Recuperando venta original...");

        try {

            const detalle = await api.reimprimirMiTicket(
                v.idOperacion
            );

            if (
                detalle.ok === false ||
                String(detalle.numero) !== String(v.numero) ||
                !Array.isArray(detalle.productos) ||
                !detalle.productos.length
            ) {
                throw new Error("Ticket original no disponible");
            }

            const r = await imprimirVentaAutomatica(
                {
                    ...detalle,
                    ok:true,
                    duplicada:false
                },
                {
                    reimpresion:true,
                    estado:setMensaje
                }
            );

            if (!r.ok || r.omitida) {
                throw new Error("Impresion no confirmada");
            }

            setMensaje("ENVIO CONFIRMADO POR EPSON: "+v.numero);

        } catch(e) {

            setMensaje("ERROR EPSON: "+e.message);

        } finally {

            lock.current = false;
            setImprimiendo(null);
        }
    }

    const trabajando = ocupado || Boolean(imprimiendo);
    const q = busqueda.trim().toLowerCase();

    const visibles = ventas.filter(v=>
        [v.numero,v.nombreCliente,v.fecha,dinero(v.total)]
            .some(x=>String(x || "").toLowerCase().includes(q))
    );

    return (
        <div className="fondo">
            <section className="ventana"
                role="dialog"
                aria-modal="true"
                aria-label="Mis tickets">

                <header>
                    <div>
                        <h2>MIS TICKETS</h2>
                        <span>{usuario.vendedor}</span>
                    </div>

                    <button disabled={trabajando}
                        onClick={onCerrar}>
                        VOLVER A CAJA
                    </button>
                </header>

                <div className="filtros">

                    <label>
                        Fecha
                        <input type="date"
                            value={fecha}
                            disabled={trabajando}
                            max={hoyLima()}
                            onChange={e=>setFecha(e.target.value)}
                        />
                    </label>

                    <label>
                        Buscar en esta pagina
                        <input
                            placeholder="Ticket, cliente o importe"
                            value={busqueda}
                            onChange={e=>setBusqueda(e.target.value)}
                        />
                    </label>

                    <button disabled={trabajando || !fecha}
                        onClick={()=>consultar(0)}>
                        ACTUALIZAR
                    </button>
                </div>

                {mensaje && (
                    <p role="status" className="mensaje">
                        {mensaje}
                    </p>
                )}

                {!visibles.length && !ocupado && (
                    <p>No se encontraron tickets.</p>
                )}

                <div className="tabla">
                    <table>
                        <thead>
                            <tr>
                                <th>Ticket</th>
                                <th>Fecha y hora</th>
                                <th>Cliente</th>
                                <th>Importe</th>
                                <th>Impresion</th>
                            </tr>
                        </thead>

                        <tbody>
                            {visibles.map(v=>(
                                <tr key={v.idOperacion}>
                                    <td>{v.numero}</td>
                                    <td>{v.fecha}</td>
                                    <td>{v.nombreCliente || "GENERAL"}</td>
                                    <td>S/ {dinero(v.total)}</td>
                                    <td>
                                        <button
                                            className="imprimir"
                                            disabled={trabajando}
                                            onClick={()=>imprimir(v)}
                                        >
                                            {imprimiendo===v.idOperacion
                                                ? "ENVIANDO..."
                                                : "REIMPRIMIR"}
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="paginacion">
                    <button
                        disabled={trabajando || offset===0}
                        onClick={()=>consultar(Math.max(0,offset-50))}
                    >
                        ANTERIOR
                    </button>

                    <span>Pagina {Math.floor(offset/50)+1}</span>

                    <button
                        disabled={trabajando || offset+50>=cantidad}
                        onClick={()=>consultar(offset+50)}
                    >
                        SIGUIENTE
                    </button>
                </div>
            </section>

            <style jsx>{`
                .fondo {
                    position:fixed;
                    inset:0;
                    z-index:10000;
                    background:#0f172abf;
                    display:flex;
                    align-items:center;
                    justify-content:center;
                    padding:12px;
                }

                .ventana {
                    width:min(1050px,100%);
                    max-height:94vh;
                    overflow:auto;
                    background:white;
                    border-radius:16px;
                    padding:18px;
                    color:#172033;
                }

                header {
                    display:flex;
                    align-items:center;
                    justify-content:space-between;
                    gap:12px;
                    padding:18px;
                    background:#172033;
                    color:white;
                    border-radius:10px;
                }

                h2 {margin:0 0 6px}

                .filtros,.paginacion {
                    display:flex;
                    flex-wrap:wrap;
                    align-items:end;
                    gap:12px;
                    margin:16px 0;
                }

                label {
                    display:grid;
                    flex:1 1 180px;
                    gap:5px;
                    font-weight:600;
                }

                input,button {
                    padding:12px;
                    min-height:44px;
                    border:1px solid #d5dce5;
                    border-radius:8px;
                    font-size:14px;
                }

                button {
                    background:#24364f;
                    color:white;
                    font-weight:bold;
                    cursor:pointer;
                }

                button:disabled {
                    opacity:.45;
                    cursor:default;
                }

                .imprimir {background:#047857}

                .mensaje {
                    background:#edf4ff;
                    padding:14px;
                    border-radius:8px;
                    font-weight:bold;
                    overflow-wrap:anywhere;
                }

                .tabla {overflow-x:auto}

                table {
                    width:100%;
                    border-collapse:collapse;
                    font-size:14px;
                    min-width:620px;
                }

                th,td {
                    padding:12px 8px;
                    border-bottom:1px solid #e2e8f0;
                    text-align:left;
                }

                th {background:#f1f5f9}

                .paginacion {
                    align-items:center;
                    justify-content:space-between;
                }
            `}</style>
        </div>
    );
}