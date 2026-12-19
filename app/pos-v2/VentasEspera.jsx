"use client";

import {useState,useEffect,useRef} from "react";

export default function VentasEspera({
    obtenerCliente,
    recuperar,
    cerrar
}) {

    const [carritos,setCarritos] = useState([]);
    const [ocupado,setOcupado] = useState(false);
    const [mensaje,setMensaje] = useState("");
    const bloqueo = useRef(false);

    async function ejecutar(accion) {

        if(bloqueo.current) return;

        bloqueo.current = true;
        setOcupado(true);
        setMensaje("");

        try {
            await accion(await obtenerCliente());
        } catch(error) {
            setMensaje(error.message);
        } finally {
            bloqueo.current = false;
            setOcupado(false);
        }
    }

    async function cargar() {

        await ejecutar(async api=>{

            const r = await api.listarEspera();

            const lista = r.carritos ??
                r.ventas ?? r.borradores;

            if(!Array.isArray(lista)) {
                throw new Error(
                    "Formato de ventas en espera no reconocido"
                );
            }

            setCarritos(lista);
        });
    }

    useEffect(()=>{
        void cargar();
    },[]);

    async function continuar(id) {

        await ejecutar(async api=>{

            const r = await api.recuperarEspera(id);

            await recuperar(r);

            cerrar();
        });
    }

    async function eliminar(id,version) {

        if(!window.confirm(
            "Eliminar esta venta en espera?"
        )) return;

        await ejecutar(async api=>{

            await api.eliminarEspera(id,version);

            setCarritos(lista=>lista.filter(
                c=>c.idBorrador!==id
            ));

            setMensaje("Venta en espera eliminada");
        });
    }

    return (
        <div style={{
            position:"fixed",
            inset:0,
            background:"rgba(15,23,42,.65)",
            display:"grid",
            placeItems:"center",
            zIndex:9999,
            padding:20
        }}>
            <section style={{
                width:"min(950px,100%)",
                maxHeight:"85vh",
                overflow:"auto",
                background:"#fff",
                borderRadius:14,
                padding:20,
                color:"#111827"
            }}>
                <header style={{
                    background:"#111827",
                    color:"#fff",
                    padding:18,
                    borderRadius:8,
                    display:"flex",
                    justifyContent:"space-between",
                    alignItems:"center"
                }}>
                    <strong>VENTAS EN ESPERA</strong>

                    <button
                        disabled={ocupado}
                        onClick={cerrar}
                    >
                        CERRAR
                    </button>
                </header>

                <p>
                    Pedidos pendientes de cobro: {carritos.length}
                </p>

                <button
                    disabled={ocupado}
                    onClick={cargar}
                >
                    ACTUALIZAR
                </button>

                {ocupado && <p>Procesando...</p>}

                <p role="status">{mensaje}</p>

                {!ocupado && !carritos.length && (
                    <p>No hay ventas en espera.</p>
                )}

                {carritos.map(c=>(
                    <article
                        key={c.idBorrador}
                        style={{
                            border:"1px solid #dbe2ea",
                            borderRadius:10,
                            padding:16,
                            marginTop:12,
                            background:"#f8fafc"
                        }}
                    >
                        <strong>
                            {c.etiqueta || "VENTA PENDIENTE"}
                        </strong>

                        <p>{c.idOperacion}</p>

                        <div style={{
                            display:"flex",
                            gap:12,
                            flexWrap:"wrap"
                        }}>
                            <button
                                disabled={ocupado}
                                onClick={()=>continuar(
                                    c.idBorrador
                                )}
                            >
                                CONTINUAR VENTA
                            </button>

                            <button
                                disabled={ocupado}
                                onClick={()=>eliminar(
                                    c.idBorrador,c.version
                                )}
                            >
                                ELIMINAR
                            </button>
                        </div>
                    </article>
                ))}
            </section>
        </div>
    );
}
