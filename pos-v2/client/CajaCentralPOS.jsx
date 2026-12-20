"use client";
import {useEffect,useRef,useState} from "react";
import {abrirVentanaReporteA4} from "./reporte-a4.mjs";
import {CAJAS,calcularCentral,centimosCentral,decimalCentral,monedaCentral,mostrarCierreCentral} from "./central-formato.mjs";

function hoyLima(){
    const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"America/Lima",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).map(x=>[x.type,x.value]));
    return p.year+"-"+p.month+"-"+p.day;
}
function montoValido(v,positivo=false){
    if(!/^\d{1,12}(\.\d{1,2})?$/.test(String(v)))return false;
    try{return positivo?centimosCentral(v)>0n:centimosCentral(v)>=0n}catch{return false}
}
const m=monedaCentral;
const hora=iso=>iso?new Intl.DateTimeFormat("es-PE",{timeZone:"America/Lima",dateStyle:"short",timeStyle:"short"}).format(new Date(iso)):"";

export default function CajaCentralPOS({usuario,api,onVolver}){
    const [fecha,setFecha]=useState(hoyLima);
    const [estado,setEstado]=useState(null);
    const [ocupado,setOcupado]=useState(false);
    const [error,setError]=useState("");
    const [mensaje,setMensaje]=useState("");
    const [fondo,setFondo]=useState("");
    const [tipo,setTipo]=useState("GASTO");
    const [concepto,setConcepto]=useState("");
    const [importe,setImporte]=useState("");
    const [contado,setContado]=useState("");
    const [pendiente,setPendiente]=useState(null);
    const pendienteRef=useRef(null);
    const bloqueo=useRef(false);
    const consulta=useRef(0);
    const ventanas=useRef(new Set());
    const clave="ANTTONELA_CENTRAL_PENDIENTE_V1:"+usuario?.vendedor+":"+fecha;

    async function pedir(accion,datosCentral={},dia=fecha){
        const r=await api.consultarHistorial({desde:dia,hasta:dia,cajaCentral:true,accionCentral:accion,datosCentral});
        if(!r?.ok){const e=new Error(r?.mensaje||"Respuesta de caja central invalida");e.codigo=r?.codigo;throw e;}
        if(r.fecha!==dia)throw new Error("Fecha de respuesta inesperada");
        return r;
    }
    async function cargar(){
        if(bloqueo.current)return;
        const id=++consulta.current;
        setOcupado(true);setError("");
        try{
            const r=await pedir("leer");
            if(id===consulta.current)setEstado(r);
        }catch(e){if(id===consulta.current)setError(e.message||"No se pudo consultar caja central");}
        finally{if(id===consulta.current)setOcupado(false)}
    }
    useEffect(()=>{
        setEstado(null);setMensaje("");setError("");setFondo("");setConcepto("");setImporte("");setContado("");
        pendienteRef.current=null;setPendiente(null);
        try{
            const p=JSON.parse(sessionStorage.getItem(clave)||"null");
            if(p?.fecha===fecha && ["abrir","movimiento","cerrar"].includes(p.accion) && p.datos?.id){
                pendienteRef.current=p;setPendiente(p);
            }
        }catch{}
        void cargar();
        return ()=>{consulta.current++};
    },[clave]);
    useEffect(()=>()=>{for(const v of ventanas.current)try{if(!v.closed)v.close()}catch{}},[]);

    function limpiarPendiente(){
        try{sessionStorage.removeItem(clave)}catch{}
        pendienteRef.current=null;setPendiente(null);
    }
    async function ejecutar(p){
        if(bloqueo.current)return;
        bloqueo.current=true;setOcupado(true);setError("");setMensaje("");
        try{
            const r=await pedir(p.accion,p.datos,p.fecha);
            setEstado(r);limpiarPendiente();
            if(p.accion==="movimiento"){setImporte("");setConcepto("");setMensaje("Movimiento registrado.");}
            if(p.accion==="abrir")setMensaje("Apertura registrada.");
            if(p.accion==="cerrar")setMensaje("Cierre guardado definitivamente. Puede imprimir o reimprimir.");
        }catch(e){
            if(e.codigo==="CENTRAL_RECHAZADA"){
                limpiarPendiente();
                setError(e.message+". Actualice la consulta antes de continuar.");
            }else{
                setError("No se confirmo el resultado. Verifique la MISMA operacion antes de registrar otra. "+e.message);
            }
        }finally{bloqueo.current=false;setOcupado(false)}
    }
    function iniciar(accion,parametros){
        if(bloqueo.current||pendienteRef.current||ocupado)return;
        try{
            const p={fecha,accion,datos:{id:crypto.randomUUID(),...parametros}};
            sessionStorage.setItem(clave,JSON.stringify(p));
            pendienteRef.current=p;setPendiente(p);void ejecutar(p);
        }catch{
            setError("No se pudo conservar el identificador de operacion. No se registro ningun movimiento.");
        }
    }

    let datos=null, errorDatos="";
    if(estado){try{datos=calcularCentral(estado)}catch(e){errorDatos=e.message}}
    const abierta=estado?.estado==="ABIERTA",cerrada=estado?.estado==="CERRADA";
    const bloqueado=ocupado||!!pendiente;
    const movs=estado?.estado==="CERRADA"?estado.cierre?.movimientos:estado?.movimientos;
    const contadoValido=montoValido(contado);
    const dif=datos&&contadoValido?centimosCentral(contado)-datos.esperado:null;
    function cerrar(){
        if(!datos||!abierta||!contadoValido||bloqueado)return;
        if(!window.confirm("Guardar el cierre definitivo del "+fecha+"?\nEfectivo esperado: "+m(datos.esperado)+"\nEfectivo contado: "+m(centimosCentral(contado))+"\nDiferencia: "+m(dif)+"\nLas ventas siguen habilitadas; futuras ventas de esta fecha no se agregaran a este cierre guardado."))return;
        iniciar("cerrar",{monto:decimalCentral(centimosCentral(contado)),esperado:decimalCentral(datos.esperado),
            ventas:String(datos.reporte.ventas.length),movimientos:String(datos.movimientos.length)});
    }
    function imprimir(){
        if(!datos?.cierre)return;
        let v;
        try{v=abrirVentanaReporteA4();ventanas.current.add(v);mostrarCierreCentral(v,datos)}
        catch(e){if(v&&!v.closed)v.close();setError(e.message)}
    }
    if(usuario?.rol!=="ADMIN")return <p>Acceso exclusivo del administrador.</p>;
    return <section className="central-pos">
        <style>{`
.central-pos{font:15px Arial,sans-serif;color:#17263d;padding:24px;background:#eef2f5;min-height:65vh}
.central-pos .cp-top{background:#15243b;color:white;padding:20px;border-radius:12px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.central-pos h1,.central-pos h2,.central-pos p{margin:0}.central-pos h1{font-size:25px}.central-pos h2{font-size:18px}
.central-pos .cp-top p{font-size:13px;color:#cfdaea;margin-top:5px}
.central-pos .cp-filtros{display:flex;align-items:end;flex-wrap:wrap;gap:12px;margin:14px 0}
.central-pos label{display:grid;gap:6px;font-weight:600;font-size:13px}
.central-pos input,.central-pos select{padding:11px 12px;border:1px solid #c7d1dc;border-radius:8px;color:#17263d;background:white;font:inherit;max-width:100%;min-width:0}
.central-pos button{font:inherit;border:1px solid #c7d1dc;border-radius:8px;background:white;color:#17263d;padding:10px 14px;cursor:pointer;font-weight:700}
.central-pos button:disabled{opacity:.5;cursor:default}
.central-pos .cp-accion{background:#08754c;color:white;border-color:#08754c}
.central-pos .cp-panel{background:white;border:1px solid #dce3ea;border-radius:12px;padding:18px;margin:12px 0;display:grid;gap:12px}
.central-pos .cp-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;align-items:end}
.central-pos .cp-totales{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}
.central-pos .cp-kpi{background:#eef3f7;padding:12px;border-radius:8px}.central-pos .cp-kpi b{font-size:24px;display:block;margin-top:4px}
.central-pos .cp-kpi.verde{background:#e7f5ed;color:#08754c}
.central-pos small,.central-pos .cp-nota{color:#61738a;font-size:12px}
.central-pos .cp-aviso{padding:12px;border-radius:8px;background:#fff1db;color:#794b0c;margin:10px 0}
.central-pos .cp-error{padding:12px;border-radius:8px;background:#fce9e9;color:#963333;margin:10px 0}
.central-pos .cp-msg{padding:12px;border-radius:8px;background:#e7f5ed;color:#08754c;margin:10px 0}
.central-pos .cp-scroll{overflow-x:auto}
.central-pos table{width:100%;border-collapse:collapse;font-size:13px}
.central-pos th,.central-pos td{padding:9px 7px;border-bottom:1px solid #e0e5eb;text-align:left}
.central-pos th{background:#f0f3f7}.central-pos th:not(:first-child),.central-pos td:not(:first-child){text-align:right;white-space:nowrap}
.central-pos .cp-movs td{text-align:left;white-space:normal;overflow-wrap:anywhere}.central-pos .cp-movs td:last-child{text-align:right;white-space:nowrap;font-weight:700}
.central-pos .cp-cierre{display:grid;gap:7px}
.central-pos .cp-linea{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid #e0e5eb}
@media(max-width:620px){.central-pos{padding:10px}.central-pos .cp-top{padding:15px}.central-pos .cp-panel{padding:12px}.central-pos h1{font-size:20px}}
        `}</style>
        <header className="cp-top"><div><h1>CAJA CENTRAL</h1><p>PRENDAS ANTTONELA · Administración</p></div><button type="button" disabled={ocupado||!!pendiente} onClick={onVolver}>Volver al historial</button></header>
        <div className="cp-filtros">
            <label>Fecha de caja<input type="date" value={fecha} max={hoyLima()} disabled={bloqueado} onChange={e=>{if(e.target.value)setFecha(e.target.value)}}/></label>
            <button type="button" disabled={ocupado} onClick={cargar}>{ocupado?"Procesando...":"Actualizar consulta"}</button>
            <b>{estado?.estado==="CERRADA"?"CAJA CERRADA":abierta?"CAJA ABIERTA":estado?"SIN APERTURA":""}</b>
        </div>
        {error&&<p className="cp-error" role="alert">{error}</p>}
        {mensaje&&<p className="cp-msg" role="status">{mensaje}</p>}
        {pendiente&&<div className="cp-aviso"><p>Hay una operación pendiente de confirmar. Se conserva su identificador para no duplicarla.</p><button disabled={ocupado} onClick={()=>ejecutar(pendiente)}>Verificar / reintentar misma operación</button></div>}
        {!!errorDatos&&<p className="cp-error">{errorDatos}. No se habilita el cierre hasta conciliar los datos.</p>}
        {datos&&<section className="cp-panel">
            <h2>Ventas por punto de venta</h2>
            <div className="cp-totales"><div className="cp-kpi"><small>Ventas realizadas</small><b>{datos.reporte.resumen.cantidad}</b></div><div className="cp-kpi verde"><small>Total vendido</small><b>{m(datos.reporte.resumen.total)}</b></div><div className="cp-kpi"><small>Efectivo neto de ventas</small><b>{m(datos.reporte.resumen.neto)}</b></div></div>
            <div className="cp-scroll"><table><thead><tr><th>Medios de pago</th>{CAJAS.map(c=><th key={c}>{c}</th>)}<th>Total</th></tr></thead><tbody>
                <tr><td>Número de ventas</td>{CAJAS.map(c=><td key={c}>{datos.reporte.porCaja[c].cantidad}</td>)}<td>{datos.reporte.resumen.cantidad}</td></tr>
                {[["Efectivo recibido","efectivo"],["Vuelto","vuelto"],["Efectivo neto","neto"],["Yape","yape"],["Plin","plin"],["Otros (incl. transf.)","otros"],["TOTAL","total"]].map(([nombre,k])=><tr key={k}><td>{nombre}</td>{CAJAS.map(c=><td key={c}>{m(datos.reporte.porCaja[c][k])}</td>)}<td><b>{m(datos.reporte.resumen[k])}</b></td></tr>)}
                <tr><td>Transferencia (sin desglose)</td>{CAJAS.map(c=><td key={c}>—</td>)}<td>—</td></tr>
            </tbody></table></div>
            <p className="cp-nota">Transferencia todavía se registra en Otros. No se atribuyen montos que no estén identificados. Los ingresos del ERP anterior solo se anotan si entran a esta misma caja y no están incluidos en el POS V2.</p>
        </section>}
        {estado?.estado==="SIN_APERTURA"&&<section className="cp-panel">
            <h2>Apertura de caja</h2><p className="cp-nota">Ingrese el dinero físico real disponible al inicio de esta fecha, incluso si fue cero. La apertura quedará guardada una sola vez.</p>
            <div className="cp-form"><label>Fondo inicial (S/)<input type="number" min="0" step="0.01" value={fondo} disabled={bloqueado} onChange={e=>setFondo(e.target.value)}/></label><button className="cp-accion" disabled={bloqueado||!montoValido(fondo)} onClick={()=>{if(window.confirm("Registrar definitivamente fondo inicial "+m(centimosCentral(fondo))+" del "+fecha+"?"))iniciar("abrir",{monto:decimalCentral(centimosCentral(fondo))})}}>Registrar apertura</button></div>
        </section>}
        {abierta&&<section className="cp-panel">
            <h2>Registrar movimiento</h2>
            <p className="cp-nota">Fondo registrado: {m(centimosCentral(estado.apertura.fondo))}. No registre aquí los vueltos ni las ventas del POS: se calculan automáticamente.</p>
            <div className="cp-form">
                <label>Tipo<select value={tipo} disabled={bloqueado} onChange={e=>setTipo(e.target.value)}><option value="GASTO">Gasto</option><option value="RETIRO">Retiro</option><option value="INGRESO">Ingreso adicional</option></select></label>
                <label>Concepto<input maxLength={160} placeholder="Motivo del movimiento" value={concepto} disabled={bloqueado} onChange={e=>setConcepto(e.target.value)}/></label>
                <label>Importe (S/)<input type="number" min="0.01" step="0.01" value={importe} disabled={bloqueado} onChange={e=>setImporte(e.target.value)}/></label>
                <button className="cp-accion" disabled={bloqueado||!concepto.trim()||!montoValido(importe,true)} onClick={()=>{if(window.confirm("Registrar "+tipo+" por "+m(centimosCentral(importe))+"?"))iniciar("movimiento",{monto:decimalCentral(centimosCentral(importe)),tipo,concepto:concepto.trim()})}}>Registrar movimiento</button>
            </div>
        </section>}
        {(abierta||cerrada)&&<section className="cp-panel"><h2>Movimientos registrados</h2><div className="cp-scroll"><table className="cp-movs"><thead><tr><th>Fecha / hora</th><th>Tipo y concepto</th><th>Responsable</th><th>Importe</th></tr></thead><tbody>
            {(movs||[]).map(v=><tr key={v.id}><td>{hora(v.registradoEn)}</td><td>{v.tipo} · {v.concepto}</td><td>{v.responsable}</td><td>{m(centimosCentral(v.importe))}</td></tr>)}
            {!movs?.length&&<tr><td colSpan={4}>No hay movimientos registrados.</td></tr>}
        </tbody></table></div></section>}
        {datos&&(abierta||cerrada)&&<section className="cp-panel">
            <h2>{cerrada?"Cierre registrado":"Cuadre de dinero físico"}</h2>
            <div className="cp-cierre">
                {[["Fondo inicial",datos.fondo],["Efectivo neto de ventas",datos.reporte.resumen.neto],["Otros ingresos",datos.ingresos],["Gastos",-datos.gastos],["Retiros",-datos.retiros]].map(([nombre,v])=><div className="cp-linea" key={nombre}><span>{nombre}</span><b>{m(v)}</b></div>)}
            </div>
            <div className="cp-kpi verde"><small>EFECTIVO ESPERADO</small><b>{m(datos.esperado)}</b></div>
            {abierta?<><label>Efectivo contado físicamente (S/)<input type="number" min="0" step="0.01" value={contado} disabled={bloqueado} onChange={e=>setContado(e.target.value)}/></label>
            {dif!==null&&<div className="cp-linea"><b>{dif===0n?"CAJA CUADRADA":dif>0n?"SOBRANTE":"FALTANTE"}</b><b style={{color:dif===0n?"#08754c":"#ad2929"}}>{m(dif)}</b></div>}
            <button className="cp-accion" disabled={bloqueado||!contadoValido} onClick={cerrar}>Guardar cierre definitivo</button></>:<>
            <div className="cp-linea"><span>Efectivo contado</span><b>{m(datos.contado)}</b></div>
            <div className="cp-linea"><b>{datos.diferencia===0n?"CAJA CUADRADA":datos.diferencia>0n?"SOBRANTE":"FALTANTE"}</b><b>{m(datos.diferencia)}</b></div>
            <p className="cp-nota">Cerrado por {datos.cierre.cerradoPor} · {hora(datos.cierre.cerradoEn)}</p>
            {!!estado.ventasPosteriores&&<p className="cp-aviso">Hay {estado.ventasPosteriores} venta(s) nuevas de esta fecha después de la captura del cierre. El cierre original se conserva; consulte el historial para revisar la diferencia.</p>}
            <button className="cp-accion" disabled={ocupado} onClick={imprimir}>IMPRIMIR / REIMPRIMIR CIERRE A4</button></>}
        </section>}
    </section>
}
