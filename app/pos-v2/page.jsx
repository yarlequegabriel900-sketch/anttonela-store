"use client";

import { useState, useRef } from "react";
import { crearClientePOS } from "../../pos-v2/client/pos-api.mjs";
import { createBrowserClient } from "@supabase/ssr";
import { crearClientePOSAutenticado } from "../../pos-v2/client/authenticated-client.mjs";

export default function CajaPOS() {

    const [codigo,setCodigo] = useState("");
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

        // POS_LOCAL_PILOTO
        if (
            process.env.NODE_ENV === "development" &&
            window.location.hostname === "127.0.0.1" &&
            window.location.port === "3106"
        ) {
            return crearClientePOS({fetchImpl:(url,opts)=>fetch(url.replace("/api/pos-v2/","/api/pos-v2-piloto/"),opts)});
        }

        const supabase = createBrowserClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL,
            process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
        );

        return crearClientePOSAutenticado({supabase});
    }

    async function agregar(e) {

        e.preventDefault();

        if (bloqueo.current || incierto || venta ||
            !codigo.trim()) return;

        bloqueo.current = true;
        setOcupado(true);

        try {

            const p = await api().buscarProducto(
                codigo.trim().toUpperCase()
            );

            if (p.precioSugerido == null) {
                throw new Error("Producto sin precio configurado");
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
                    precio:Number(p.precioSugerido),
                    normal:p.precioNormal,
                    stock:p.stock
                }];
            });

            setCodigo("");
            setMensaje("Producto agregado");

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
    }

    const bloqueado = ocupado || incierto || Boolean(venta);

    return (
        <main className="pos">
            <header>
                <h1>PRENDAS ANTTONELA</h1>
                <span>TIENDA FISICA | POS 2.0 | PILOTO</span>
            </header>

            <section className="panel">

                <h2>Datos del cliente</h2>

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
                        placeholder="Escanear codigo de barras"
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
                                    <td>{p.stock}</td>
                                    <td>
                                        <input
                                            type="number"
                                            min="1"
                                            step="1"
                                            disabled={bloqueado}
                                            value={p.cantidad}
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
                                            value={p.precio}
                                            onChange={e=>editar(
                                                i,"precio",
                                                Number(e.target.value)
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

                <h2>Pagos</h2>

                <div className="pagos">
                    {Object.keys(pagos).map(p=>(
                        <label key={p}>
                            {p.toUpperCase()}
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={pagos[p]}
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

            <style jsx>{`
                .pos {
                    min-height:100vh;
                    background:#f1f3f6;
                    padding:20px;
                    color:#172033;
                    font-family:Arial,sans-serif;
                }
                header {
                    background:#172033;
                    color:white;
                    padding:22px;
                    border-radius:12px;
                }
                h1 {margin:0 0 8px;}
                .panel {
                    background:white;
                    padding:20px;
                    margin-top:16px;
                    border-radius:12px;
                }
                .fila,.pagos {
                    display:flex;
                    flex-wrap:wrap;
                    gap:12px;
                    margin:16px 0;
                }
                input,select,button {
                    padding:12px;
                    border:1px solid #ccd1da;
                    border-radius:6px;
                    font-size:16px;
                }
                input {min-width:0;}
                .fila input {flex:1;}
                button {
                    background:#172033;
                    color:white;
                    cursor:pointer;
                }
                button:disabled {opacity:.5;cursor:default;}
                .tabla {overflow:auto;}
                table {
                    width:100%;
                    border-collapse:collapse;
                }
                th,td {
                    padding:12px;
                    border-bottom:1px solid #ddd;
                    text-align:left;
                }
                td input {width:85px;}
                .pagos label {flex:1;min-width:130px;}
                .pagos input {
                    display:block;
                    width:100%;
                    box-sizing:border-box;
                }
                .totales {
                    display:grid;
                    gap:8px;
                    text-align:right;
                    padding:20px 0;
                }
                .totales strong {font-size:32px;}
                .confirmar {
                    width:100%;
                    background:#167744;
                    font-size:22px;
                    font-weight:bold;
                    padding:20px;
                }
            `}</style>
        </main>
    );
}



