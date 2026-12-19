"use client";

import { useState, useRef } from "react";
import { crearSesionPOS } from "./session.mjs";

export default function AccesoPOS({ children }) {

    const sesion = useRef(null);

    const [usuario, setUsuario] = useState(null);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [visible, setVisible] = useState(false);
    const [ocupado, setOcupado] = useState(false);
    const [error, setError] = useState("");

    async function ingresar(e) {
        e.preventDefault();

        if (ocupado) return;

        setOcupado(true);
        setError("");

        try {
            if (!sesion.current) {
                sesion.current = crearSesionPOS({
                    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
                    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
                });
            }

            const cuenta = await sesion.current.ingresar(
                email,
                password
            );

            setUsuario(cuenta);

        } catch (e) {
            setError(e.message || "No se pudo iniciar sesion");
        } finally {
            setPassword("");
            setVisible(false);
            setOcupado(false);
        }
    }

    async function salir() {
        const anterior = sesion.current;

        sesion.current = null;
        setUsuario(null);
        setPassword("");
        setEmail("");
        setVisible(false);
        setError("");

        try {
            await anterior?.salir();
        } catch {
            setError("Sesion local cerrada. Revocacion remota pendiente.");
        }
    }

    if (usuario) {
        return (
            <div>
                <header style={{
                    display:"flex",
                    alignItems:"center",
                    justifyContent:"space-between",
                    flexWrap:"wrap",
                    gap:12,
                    padding:"12px 20px",
                    background:"#242124",
                    color:"#fff"
                }}>
                    <strong>PRENDAS ANTTONELA | CAJA</strong>

                    <span>
                        {usuario.vendedor} | {usuario.rol}
                    </span>

                    <button onClick={salir}>
                        Cerrar sesion
                    </button>
                </header>

                {typeof children === "function"
                    ? children({
                        usuario,
                        api:sesion.current.obtenerAPI()
                    })
                    : children}
            </div>
        );
    }

    const campo = {
        width:"100%",
        padding:"13px",
        border:"1px solid #d7cbd0",
        borderRadius:8,
        boxSizing:"border-box",
        fontSize:16
    };

    return (
        <main style={{
            minHeight:"100vh",
            display:"grid",
            placeItems:"center",
            background:"#f5edf0",
            padding:20,
            fontFamily:"Arial, sans-serif"
        }}>
            <form onSubmit={ingresar} style={{
                width:"100%",
                maxWidth:400,
                background:"#fff",
                padding:32,
                borderRadius:18,
                boxSizing:"border-box",
                boxShadow:"0 12px 40px #00000015"
            }}>
                <h1 style={{
                    textAlign:"center",
                    color:"#8e3858",
                    fontSize:25
                }}>
                    PRENDAS ANTTONELA
                </h1>

                <p style={{
                    textAlign:"center",
                    color:"#555",
                    marginBottom:28
                }}>
                    Sistema de caja | POS V2
                </p>

                <label htmlFor="pos-email">
                    Usuario
                </label>

                <input
                    id="pos-email"
                    type="email"
                    value={email}
                    onChange={e=>setEmail(e.target.value)}
                    required
                    autoComplete="off"
                    style={{...campo,margin:"8px 0 18px"}}
                />

                <label htmlFor="pos-password">
                    Contrasena
                </label>

                <input
                    id="pos-password"
                    type={visible ? "text" : "password"}
                    value={password}
                    onChange={e=>setPassword(e.target.value)}
                    required
                    autoComplete="off"
                    style={{...campo,margin:"8px 0"}}
                />

                <label style={{display:"block",marginBottom:18}}>
                    <input
                        type="checkbox"
                        checked={visible}
                        onChange={e=>setVisible(e.target.checked)}
                    />
                    {" "}Mostrar contrasena
                </label>

                {error && (
                    <p role="alert" style={{color:"#b42318"}}>
                        {error}
                    </p>
                )}

                <button
                    type="submit"
                    disabled={ocupado}
                    style={{
                        width:"100%",
                        padding:15,
                        border:0,
                        borderRadius:8,
                        background:"#8e3858",
                        color:"#fff",
                        fontWeight:"bold",
                        fontSize:16,
                        cursor:ocupado ? "wait" : "pointer"
                    }}
                >
                    {ocupado ? "VERIFICANDO..." : "INGRESAR A CAJA"}
                </button>

                <p style={{
                    textAlign:"center",
                    color:"#777",
                    fontSize:12,
                    marginTop:22
                }}>
                    Acceso exclusivo para personal autorizado
                </p>
            </form>
        </main>
    );
}