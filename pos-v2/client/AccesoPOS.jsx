"use client";

import {useState,useRef} from "react";
import HistorialAdminPOS from "./HistorialAdminPOS";
import {crearSesionPOS} from "./session.mjs";
import {crearClientePOS} from "./pos-api.mjs";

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

                api.current = crearClientePOS({
                    fetchImpl:(url,opciones={})=>{
                        if(!token.current) {
                            throw new Error("Sesion cerrada");
                        }

                        const headers = new Headers(opciones.headers);

                        headers.set(
                            "Authorization",
                            "Bearer "+token.current
                        );

                        return fetch(url,{
                            ...opciones,
                            headers,
                            cache:"no-store"
                        });
                    }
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

                    children({
                        usuario,
                        api:api.current
                    })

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