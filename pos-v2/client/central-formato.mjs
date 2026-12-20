import {prepararReporteA4,htmlReporteA4} from "./reporte-a4.mjs";
export const CAJAS=["CAJA-1","CAJA-2","CAJA-3"];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function centimosCentral(v,negativo=false){
    const m=String(v??"").match(/^(-?)(\d{1,15})(?:\.(\d{1,2})0*|\.0+)?$/);
    if(!m||(!negativo&&m[1])) throw new Error("Importe invalido");
    return (m[1]?-1n:1n)*(BigInt(m[2])*100n+BigInt((m[3]||"").padEnd(2,"0")||"0"));
}
export function decimalCentral(c){const s=c<0n?-c:c;return (c<0n?"-":"")+String(s/100n)+"."+String(s%100n).padStart(2,"0")}
export function monedaCentral(c){const s=c<0n?-c:c;return (c<0n?"− ":"")+"S/ "+new Intl.NumberFormat("en-US").format(s/100n)+"."+String(s%100n).padStart(2,"0")}
export function calcularCentral(estado){
    if(!estado?.ok||!["SIN_APERTURA","ABIERTA","CERRADA"].includes(estado.estado))throw new Error("Caja central no disponible");
    const cierre=estado.estado==="CERRADA"?estado.cierre:null;
    const reporte=prepararReporteA4(cierre?.reporte||estado.reporte,estado.fecha,null);
    const fondo=centimosCentral(cierre?.fondo??estado.apertura?.fondo??"0");
    const movimientos=cierre?.movimientos||estado.movimientos||[];
    if(!Array.isArray(movimientos))throw new Error("Movimientos invalidos");
    const tot={INGRESO:0n,GASTO:0n,RETIRO:0n},ids=new Set();
    for(const mov of movimientos){
        if(!mov.id||ids.has(mov.id)||!Object.hasOwn(tot,mov.tipo))throw new Error("Movimiento inconsistente");
        ids.add(mov.id);const monto=centimosCentral(mov.importe);if(monto<=0n)throw new Error("Movimiento inconsistente");tot[mov.tipo]+=monto;
    }
    const esperado=fondo+reporte.resumen.neto+tot.INGRESO-tot.GASTO-tot.RETIRO;
    const contado=cierre?centimosCentral(cierre.contado):null;
    const diferencia=contado===null?null:contado-esperado;
    if(cierre&&(centimosCentral(cierre.esperado,true)!==esperado||
        centimosCentral(cierre.diferencia,true)!==diferencia||
        centimosCentral(cierre.efectivoNeto)!==reporte.resumen.neto||
        centimosCentral(cierre.ingresos)!==tot.INGRESO||
        centimosCentral(cierre.gastos)!==tot.GASTO||
        centimosCentral(cierre.retiros)!==tot.RETIRO))throw new Error("El cierre guardado no coincide con su detalle");
    return {reporte,fondo,movimientos,ingresos:tot.INGRESO,gastos:tot.GASTO,retiros:tot.RETIRO,
        esperado,contado,diferencia,cierre,estado:estado.estado,fecha:estado.fecha};
}
const horaLima=iso=>new Intl.DateTimeFormat("es-PE",{timeZone:"America/Lima",dateStyle:"short",timeStyle:"short"}).format(new Date(iso));
export function htmlCierreCentral(datos){
    if(!datos.cierre)throw new Error("Primero registre el cierre definitivo.");
    const c=datos.cierre,m=monedaCentral,e=esc,t=datos.reporte.resumen;
    const fila=(nombre,valor)=>`<tr><td>${nombre}</td><td>${m(valor)}</td></tr>`;
    const tipo=datos.diferencia===0n?"CUADRADA":datos.diferencia<0n?"FALTANTE":"SOBRANTE";
    const clase=datos.diferencia===0n?"positivo":datos.diferencia<0n?"alerta":"sobrante";
    const cuadre=`<section class="grupo cuadre"><h2>Cuadre de dinero físico · Caja central</h2>
    <table><tbody>
    ${fila("Fondo inicial (no es una venta)",datos.fondo)}
    ${fila("Efectivo neto generado por ventas",t.neto)}
    ${fila("Otros ingresos de efectivo",datos.ingresos)}
    ${fila("Gastos",-datos.gastos)}
    ${fila("Retiros",-datos.retiros)}
    </tbody></table>
    <div class="kpis">
    <div class="kpi positivo"><span>EFECTIVO ESPERADO</span><strong>${m(datos.esperado)}</strong></div>
    <div class="kpi"><span>EFECTIVO CONTADO</span><strong>${m(datos.contado)}</strong></div>
    <div class="kpi ${clase}"><span>${tipo}</span><strong>${m(datos.diferencia)}</strong></div>
    </div>
    <p class="nota">Movimientos registrados: ${datos.movimientos.length}. El detalle se conserva en Caja Central.</p>
    <p class="nota">Apertura: ${e(c.abiertoPor)} · ${e(horaLima(c.abiertoEn))} &nbsp; | &nbsp; Cierre: ${e(c.cerradoPor)} · ${e(horaLima(c.cerradoEn))}</p></section>`;
    return htmlReporteA4(datos.reporte,c.cerradoPor,cuadre);
}

export function mostrarCierreCentral(ventana,datos){
    if(ventana.closed)return;
    ventana.document.open();ventana.document.write(htmlCierreCentral(datos));ventana.document.close();
    ventana.document.getElementById("imprimir").addEventListener("click",()=>{ventana.focus();ventana.print()});
    ventana.document.getElementById("cerrar").addEventListener("click",()=>ventana.close());
    ventana.focus();
}
