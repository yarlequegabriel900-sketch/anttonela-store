"use client";

import {useState,useRef} from "react";
import HistorialAdminPOS from "./HistorialAdminPOS";
import {crearSesionPOS} from "./session.mjs";
import {crearClientePOS} from "./pos-api.mjs";
import {crearTransporteCaja} from "./sesion-transporte.mjs";

export default function AccesoPOS({children}) {

    const [usuario,setUsuario] = useState(null);
    const [modo,setModo] = useState("CAJA");
    const [caja,setCaja] = useState("CAJA-1");
    const [password,setPassword] = useState("");
    const [error,setError] = useState("");
    const [ocupado,setOcupado] = useState(false);

    const api = useRef(null);
    const token = useRef(null);
    const sesionAdmin = useRef(null);

    // POS_ESTABILIDAD_401_V1: keep the mounted cashier and renew only by password.
    const generacionCaja = useRef(0);
    const solicitudCaja = useRef(null);
    const [reingreso,setReingreso] = useState(null);
    const [claveReingreso,setClaveReingreso] = useState("");
    const [errorReingreso,setErrorReingreso] = useState("");
    const [ocupadoReingreso,setOcupadoReingreso] = useState(false);

    function solicitarReingreso(cajaActual,generacion) {
        if (generacionCaja.current !== generacion) return Promise.resolve(false);
        if (solicitudCaja.current) return solicitudCaja.current.promesa;
        let resolver;
        const promesa = new Promise(r=>{resolver=r;});
        solicitudCaja.current={caja:cajaActual,generacion,promesa,resolver,enCurso:false};
        setClaveReingreso("");
        setErrorReingreso("");
        setReingreso(cajaActual);
        return promesa;
    }

    function cerrarReingreso(resultado=false) {
        const solicitud=solicitudCaja.current;
        solicitudCaja.current=null;
        setClaveReingreso("");
        setErrorReingreso("");
        setOcupadoReingreso(false);
        setReingreso(null);
        solicitud?.resolver(resultado);
    }

    async function renovarCaja(e) {
        e.preventDefault();
        const solicitud=solicitudCaja.current;
        if(!solicitud || solicitud.enCurso) return;
        solicitud.enCurso=true;
        setOcupadoReingreso(true);
        setErrorReingreso("");
        const clave=claveReingreso;
        setClaveReingreso("");
        const controller=new AbortController();
        const timer=setTimeout(()=>controller.abort(),35000);
        try {
            const r=await fetch("/api/pos-v2-acceso",{
                method:"POST",cache:"no-store",
                headers:{"Content-Type":"application/json"},
                body:JSON.stringify({caja:solicitud.caja,password:clave}),
                signal:controller.signal
            });
            const d=await r.json();
            if(solicitudCaja.current!==solicitud || generacionCaja.current!==solicitud.generacion) return;
            if(!r.ok || !d.ok || !d.token || d.usuario?.rol!=="CAJERO" ||
                d.usuario.vendedor!==solicitud.caja) {
                throw new Error(r.status===429?"Demasiados intentos. Espere antes de volver a intentar.":"No se pudo validar la clave de esta caja.");
            }
            token.current=d.token;
            cerrarReingreso(true);
        } catch(e) {
            if(solicitudCaja.current===solicitud) {
                solicitud.enCurso=false;
                setErrorReingreso(e.name==="AbortError"?"Sin respuesta. Intente nuevamente.":e.message);
                setOcupadoReingreso(false);
            }
        } finally { clearTimeout(timer); }
    }


    async function ingresar(e) {
        e.preventDefault();

        if(ocupado) return;

        setOcupado(true);
        setError("");

        try {
            if(modo === "ADMIN") {

                sesionAdmin.current = crearSesionPOS({
                    url:process.env.NEXT_PUBLIC_SUPABASE_URL,
                    anonKey:process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
                });

                const u = await sesionAdmin.current.ingresar(
                    "yarlequegabriel900@gmail.com",
                    password
                );

                if(u.rol !== "ADMIN") {
                    await sesionAdmin.current.salir();
                    throw new Error("Acceso administrativo rechazado");
                }

                api.current = sesionAdmin.current.obtenerAPI();
                setUsuario(u);

            } else {

                const r = await fetch("/api/pos-v2-acceso",{
                    method:"POST",
                    cache:"no-store",
                    headers:{"Content-Type":"application/json"},
                    body:JSON.stringify({caja,password})
                });

                const datos = await r.json();

                if(!r.ok || !datos.ok || !datos.token) {
                    throw new Error(
                        datos.mensaje || "Acceso no autorizado"
                    );
                }

                token.current = datos.token;
                const generacion=++generacionCaja.current;
                const cajaActual=datos.usuario.vendedor;
                api.current=crearClientePOS({
                    fetchImpl:crearTransporteCaja({
                        tokenActual:()=>token.current,
                        activo:()=>generacionCaja.current===generacion,
                        reautenticar:()=>solicitarReingreso(cajaActual,generacion)
                    })
                });

                setUsuario(datos.usuario);
            }

        } catch(e) {
            token.current = null;
            api.current = null;
            setError(e.message || "No se pudo ingresar");
        } finally {
            setPassword("");
            setOcupado(false);
        }
    }

    async function salir() {
        generacionCaja.current++;
        cerrarReingreso(false);
        token.current = null;
        api.current = null;
        setUsuario(null);
        setPassword("");
        setError("");
        setModo("CAJA");

        const admin = sesionAdmin.current;
        sesionAdmin.current = null;

        if(admin) {
            try {
                await admin.salir();
            } catch {}
        }
    }

    if(usuario && api.current) {
        return (
            <>
                {usuario.rol === "ADMIN" && (
<div style={{
                    display:"flex",
                    justifyContent:"space-between",
                    alignItems:"center",
                    padding:"10px 20px",
                    background:"#172033",
                    color:"#fff"
                }}>
                    <strong>
                        PRENDAS ANTTONELA | {usuario.rol === "ADMIN" ? "ADMINISTRACION" : usuario.vendedor}
                    </strong>

                    <button onClick={salir}>
                        Cerrar sesion
                    </button>
                </div>
                )}

                {usuario.rol === "ADMIN" ? (

                    <main style={{
                        minHeight:"100vh",
                        background:"#eef1f5",
                        padding:"20px",
                        boxSizing:"border-box"
                    }}>

                        <div style={{
                            maxWidth:1400,
                            margin:"0 auto",
                            background:"#fff",
                            borderRadius:12,
                            overflow:"auto"
                        }}>

                            <HistorialAdminPOS
                                usuario={usuario}
                                api={api.current}
                            />

                        </div>

                    </main>

                ) : (

                    <>
                        <div inert={reingreso ? true : undefined}>{children({usuario,api:api.current,salir})}</div>
                        {reingreso && (
                            <div style={{position:"fixed",inset:0,zIndex:2147483647,background:"#101c2cbf",display:"grid",placeItems:"center",padding:16}}>
                                <form onSubmit={renovarCaja} role="dialog" aria-modal="true" aria-label="Renovar acceso de caja"
                                    style={{background:"#fff",color:"#17263d",width:"min(460px,100%)",padding:24,borderRadius:16,boxShadow:"0 16px 45px #0004",display:"grid",gap:14}}>
                                    <h2 style={{fontSize:23,margin:0}}>Confirma tu acceso</h2>
                                    <p style={{margin:0}}>La sesion de {reingreso} necesita validarse. Tu venta y tus prendas se conservan.</p>
                                    <label style={{display:"grid",gap:6}}>Clave de caja
                                        <input autoFocus type="password" autoComplete="current-password" required maxLength={128}
                                            disabled={ocupadoReingreso} value={claveReingreso} onChange={e=>setClaveReingreso(e.target.value)}
                                            style={{padding:12,border:"1px solid #aab7c5",borderRadius:8,fontSize:18,width:"100%"}}/>
                                    </label>
                                    {errorReingreso && <p role="alert" style={{color:"#ad2929",margin:0}}>{errorReingreso}</p>}
                                    <button type="submit" disabled={ocupadoReingreso || !claveReingreso}
                                        style={{background:"#087b4c",color:"#fff",border:0,padding:14,borderRadius:9,fontWeight:700}}>
                                        {ocupadoReingreso?"Validando...":"Continuar en la misma caja"}
                                    </button>
                                    <button type="button" disabled={ocupadoReingreso} onClick={()=>cerrarReingreso(false)}
                                        style={{background:"#edf1f5",border:0,padding:10,borderRadius:8}}>Cancelar</button>
                                </form>
                            </div>
                        )}
                    </>

                )}
            </>
        );
    }

    return (
        <main style={{
            minHeight:"100vh",
            display:"grid",
            placeItems:"center",
            background:"#eef1f5",
            padding:20,
            fontFamily:"Arial,sans-serif"
        }}>
            <form onSubmit={ingresar} style={{
                width:"100%",
                maxWidth:420,
                background:"#fff",
                padding:30,
                borderRadius:14,
                boxShadow:"0 8px 30px #0002",
                color:"#172033"
            }}>
                <h1 style={{textAlign:"center"}}>
                    PRENDAS ANTTONELA
                </h1>

                <p style={{textAlign:"center"}}>
                    {modo === "CAJA"
                        ? "Sistema de caja"
                        : "Acceso administrativo"}
                </p>

                {modo === "CAJA" && (
                    <select
                        value={caja}
                        onChange={e=>setCaja(e.target.value)}
                        style={{
                            width:"100%",
                            padding:14,
                            marginBottom:15
                        }}
                    >
                        <option value="CAJA-1">CAJA 1</option>
                        <option value="CAJA-2">CAJA 2</option>
                        <option value="CAJA-3">CAJA 3</option>
                    </select>
                )}

                <input
                    type="password"
                    value={password}
                    onChange={e=>setPassword(e.target.value)}
                    placeholder={
                        modo === "CAJA"
                        ? "Password de caja"
                        : "Password del administrador"
                    }
                    autoComplete="off"
                    maxLength={128}
                    required
                    style={{
                        width:"100%",
                        padding:14,
                        boxSizing:"border-box",
                        marginBottom:15
                    }}
                />

                {error && (
                    <p role="alert" style={{color:"#b91c1c"}}>
                        {error}
                    </p>
                )}

                <button
                    type="submit"
                    disabled={ocupado}
                    style={{
                        width:"100%",
                        padding:15,
                        background:"#172033",
                        color:"#fff",
                        border:0,
                        borderRadius:7,
                        fontWeight:"bold"
                    }}
                >
                    {ocupado ? "Verificando..." : "INGRESAR"}
                </button>

                <button
                    type="button"
                    disabled={ocupado}
                    onClick={()=>{
                        setModo(modo==="CAJA"?"ADMIN":"CAJA");
                        setPassword("");
                        setError("");
                    }}
                    style={{
                        width:"100%",
                        marginTop:20,
                        padding:12,
                        background:"transparent",
                        border:"1px solid #ddd",
                        borderRadius:7
                    }}
                >
                    {modo==="CAJA"
                        ? "Historial - Administrador"
                        : "Volver a caja"}
                </button>
            </form>
        </main>
    );
}