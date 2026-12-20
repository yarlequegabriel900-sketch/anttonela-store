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
    const c=datos.cierre,m=monedaCentral,e=esc, t=datos.reporte.resumen;
    const fila=(nombre,valor,clase="")=>`<tr class="${clase}"><td>${nombre}</td><td>${m(valor)}</td></tr>`;
    const movimientos=datos.movimientos.map(v=>`<tr><td>${e(horaLima(v.registradoEn))}</td><td>${e(v.tipo)} · ${e(v.concepto)}<small style="display:block;color:#607287">${e(v.responsable)}</small></td><td class="monto">${m(centimosCentral(v.importe))}</td></tr>`).join("");
    const cuadre=`<section class="grupo"><h2>Cuadre de dinero físico · Caja central</h2>
       <table class="pagos"><tbody>
       ${fila("Fondo inicial",datos.fondo)}
       ${fila("Efectivo neto de ventas",t.neto)}
       ${fila("Otros ingresos de efectivo",datos.ingresos)}
       ${fila("Gastos",datos.gastos)}
       ${fila("Retiros",datos.retiros)}
       ${fila("EFECTIVO ESPERADO",datos.esperado,"fila-neta")}
       ${fila("EFECTIVO CONTADO",datos.contado)}
       ${fila("DIFERENCIA"+(datos.diferencia===0n?" · CUADRADA":datos.diferencia>0n?" · SOBRANTE":" · FALTANTE"),datos.diferencia,datos.diferencia===0n?"fila-neta":"fila-diferencia")}
       </tbody></table><p style="font-size:10px;margin:5px 0">Apertura: ${e(c.abiertoPor)} · ${e(horaLima(c.abiertoEn))}<br/>Cierre: ${e(c.cerradoPor)} · ${e(horaLima(c.cerradoEn))}</p>
       </section>
       ${datos.movimientos.length?`<section class="detalles"><h2>Movimientos de caja central</h2><table><thead><tr><th>Fecha / hora</th><th>Concepto / responsable</th><th class="monto">Importe</th></tr></thead><tbody>${movimientos}</tbody></table></section>`:""}`;
    let html=htmlReporteA4(datos.reporte,c.cerradoPor);
    html=html.replace("<h1>CONSOLIDADO GENERAL</h1>","<h1>CIERRE DE CAJA CENTRAL</h1>")
      .replace("Reporte A4 | CONSOLIDADO GENERAL","Cierre A4 | CAJA CENTRAL")
      .replace("REPORTE DIARIO DE VENTAS","CIERRE DIARIO · TIENDA FÍSICA")
      .replace('<section class="detalles"><h2>Detalle de ventas</h2>',cuadre+'<section class="detalles"><h2>Detalle de ventas</h2>')
      .replace("Firma del cajero / responsable de cajas","Firma del responsable de caja central")
      .replace("</style>",".fila-diferencia{background:#fff0ef;color:#9c2525;font-weight:bold}.detalles{margin-top:8px}@media print{.detalles tr{break-inside:avoid}}\n</style>");
    return html;
}
export function mostrarCierreCentral(ventana,datos){
    if(ventana.closed)return;
    ventana.document.open();ventana.document.write(htmlCierreCentral(datos));ventana.document.close();
    ventana.document.getElementById("imprimir").addEventListener("click",()=>{ventana.focus();ventana.print()});
    ventana.document.getElementById("cerrar").addEventListener("click",()=>ventana.close());
    ventana.focus();
}
