const CAJAS=["CAJA-1","CAJA-2","CAJA-3"];
const enteros=new Intl.NumberFormat("en-US",{maximumFractionDigits:0});
const escapeHtml=v=>String(v??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const moneda=c=> "S/ "+enteros.format(c/100n)+"."+String(c%100n).padStart(2,"0");
function centimos(v) {
    const m=String(v??"").match(/^(\d+)(?:\.(\d{1,2})0*|\.0+)?$/);
    if(!m) throw new Error("Importe invalido");
    return BigInt(m[1])*100n+BigInt((m[2]||"").padEnd(2,"0")||"0");
}
const cero=()=>({cantidad:0,total:0n,efectivo:0n,vuelto:0n,neto:0n,yape:0n,plin:0n,otros:0n});
export function prepararReporteA4(respuesta, fecha, caja) {
    const alcance=caja||"TODAS";
    if(!respuesta?.ok || respuesta.fecha!==fecha || respuesta.caja!==alcance || !Array.isArray(respuesta.ventas))
        throw new Error(respuesta?.mensaje || "No se pudo validar el reporte.");
    const resumen=cero(), porCaja=Object.fromEntries(CAJAS.map(c=>[c,cero()]));
    const ids=new Set();
    const ventas=respuesta.ventas.map(v=>{
        if(!v.idOperacion || !v.numero || ids.has(v.idOperacion) || !CAJAS.includes(v.caja) ||
            (alcance!=="TODAS" && v.caja!==alcance)) {
            throw new Error("Reporte inconsistente. Consulte nuevamente.");
        }
        ids.add(v.idOperacion);
        let t;
        try {
            t={cantidad:1,total:centimos(v.total),efectivo:centimos(v.efectivo),
                vuelto:centimos(v.vuelto),yape:centimos(v.yape),plin:centimos(v.plin),otros:centimos(v.otros)};
            t.neto=t.efectivo-t.vuelto;
            if(!Number.isInteger(Number(v.cantidad)) || Number(v.cantidad)<1 || Number(v.invalidos)!==0 ||
                t.total<=0n || t.neto<0n || t.neto+t.yape+t.plin+t.otros!==t.total) throw new Error("Pagos no conciliados");
        } catch {
            throw new Error("No cuadran los pagos de la venta "+v.numero+". Revise el registro antes de imprimir.");
        }
        for(const objeto of [resumen,porCaja[v.caja]]) {
            for(const k of Object.keys(t)) objeto[k]+=t[k];
        }
        return {numero:v.numero,hora:v.hora,cliente:v.cliente||"GENERAL",caja:v.caja,total:t.total};
    });
    const fechaVista=fecha.split("-").reverse().join("/");
    const generado=new Date(respuesta.generado);
    if(!Number.isFinite(generado.getTime())) throw new Error("Fecha de consulta invalida.");
    return {fecha,fechaVista,alcance,resumen,porCaja,ventas,generado:new Intl.DateTimeFormat("es-PE",{
        timeZone:"America/Lima",dateStyle:"short",timeStyle:"medium"
    }).format(generado)};
}

function comparativaCajas(r){
 const campos=[["Ventas","cantidad"],["Efectivo recibido","efectivo"],["Vuelto","vuelto"],["Efectivo neto","neto"],["Yape","yape"],["Plin","plin"],["Transferencia (sin desglose)",null],["Otros (incl. transf.)","otros"],["TOTAL VENDIDO","total"]];
 const valor=(obj,k)=>k===null?"—":k==="cantidad"?obj[k]:moneda(obj[k]);
 return `<section class="grupo"><h2>Resumen de medios de pago por caja</h2><table class="resumen-cajas"><thead><tr><th>Medio de pago</th>${CAJAS.map(c=>`<th>${c}</th>`).join("")}<th>Total</th></tr></thead><tbody>${campos.map(([label,k])=>`<tr class="${k==="total"?"fila-total":k==="neto"?"fila-neta":""}"><td>${label}</td>${CAJAS.map(c=>`<td>${valor(r.porCaja[c],k)}</td>`).join("")}<td>${valor(r.resumen,k)}</td></tr>`).join("")}</tbody></table><p class="nota-transferencia">Transferencia: sin desglose independiente; incluida en Otros cuando se registró allí.</p></section>`;
}
export function htmlReporteA4(r, administrador) {
    const e=escapeHtml, m=moneda, t=r.resumen, todas=r.alcance==="TODAS";
    const titulo=todas?"CONSOLIDADO GENERAL":r.alcance;
    const filaPago=(nombre,c,clase="")=>`<tr class="${clase}"><td>${nombre}</td><td>${m(c)}</td></tr>`;
    const filas=r.ventas.map(v=>`<tr><td class="ref"><strong>${e(v.hora)}</strong><small>${e(v.numero)}</small></td><td>${e(v.cliente)}</td>${todas?`<td class="caja">${e(v.caja)}</td>`:""}<td class="monto">${m(v.total)}</td></tr>`).join("");
    const resumenCajas=todas?comparativaCajas(r):"";
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Reporte A4 | ${e(titulo)} | ${e(r.fecha)}</title>
<style>
@page { size: A4 portrait; margin:12mm; }
* { box-sizing:border-box; }
:root{color-scheme:light; font-family:Arial,Helvetica,sans-serif; color:#1a2940; font-size:12px}
body{margin:0;background:#edf2f5;line-height:1.4;}
.acciones{max-width:210mm;margin:12px auto;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 10px;}
.acciones button{font:inherit;font-weight:bold;cursor:pointer;padding:11px 17px;border:0;border-radius:7px;background:#08754c;color:white;font-size:14px;}
.acciones button.secundario{background:#fff;border:1px solid #c9d3de;color:#15243b;}
.acciones div{display:flex;flex-wrap:wrap;gap:8px;}
.hoja{width:210mm;max-width:100%;margin:0 auto 24px;padding:12mm;background:#fff;box-shadow:0 3px 16px #26364a26;}
.marca{display:flex;gap:12px;align-items:center;margin:0 0 13px;}
.logo{width:44px;height:44px;border-radius:9px;background:#f7ded3;color:#694238;font-weight:900;font-size:22px;display:grid;place-items:center;flex-shrink:0;}
.marca h1{font-size:20px;margin:0;line-height:1.15;letter-spacing:.15px;}
.submarca{color:#607287;font-size:11px;margin:3px 0 0;}
.cabecera{background:#15243b;color:#fff;text-align:center;padding:14px;border-radius:5px;border:1px solid #15243b;}
.cabecera p{font-weight:600;letter-spacing:.05em;font-size:11px;margin:0 0 3px;}
.cabecera h1{margin:0;font-size:25px;line-height:1.2;}
.cabecera .fecha{margin:4px 0 0;font-size:13px;font-weight:400;letter-spacing:0;color:#fff;}
.meta{display:flex;justify-content:space-between;flex-wrap:wrap;color:#536478;font-size:10px;margin:8px 0 12px;gap:3px 8px;}
.kpis{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin:0 0 13px;}
.kpi{border-radius:5px;border:1px solid #dce2ea;background:#f0f3f7;padding:10px 12px;}
.kpi span{display:block;font-size:11px;color:#46596d;}
.kpi strong{display:block;font-size:25px;line-height:1.26;}
.kpi.ventas{background:#e7f5ed;border-color:#bbd9c9;color:#08754c;}
h2{font-size:13px;margin:0 0 5px;}
.grupo{margin:0 0 13px;break-inside:avoid;}
table{border-collapse:collapse;width:100%;font-size:11px;table-layout:fixed;}
td,th{border-bottom:1px solid #dce2e9;padding:6px 7px;text-align:left;overflow-wrap:anywhere;vertical-align:middle;}
th{background:#eef2f6;color:#405369;font-size:10px;font-weight:bold;}
tr{break-inside:avoid;page-break-inside:avoid;}
thead{display:table-header-group;}
.pagos td:last-child,.resumen-cajas td:last-child,.resumen-cajas th:last-child,.monto,th.monto{text-align:right;font-weight:bold;font-variant-numeric:tabular-nums;}
.resumen-cajas td:nth-child(2),.resumen-cajas th:nth-child(2){text-align:right;}
.pagos td:last-child{width:38%;}
.fila-neta{background:#edf7f1;font-weight:bold;color:#08754c;}
.fila-total{border-top:2px solid #d6e3da;color:#08754c;font-weight:bold;}
.detalles h2{break-after:avoid;page-break-after:avoid;}
.detalles th:first-child{width:${todas?32:35}%;}
.detalles th.monto{width:23%;}
.detalles th.caja{width:16%;}
.detalles small{display:block;color:#607287;font-size:9px;margin-top:1px;overflow-wrap:anywhere;line-height:1.25;}
.detalles .ref{font-variant-numeric:tabular-nums;}
.detalles .caja{white-space:nowrap;font-size:10px;}
.monto{white-space:nowrap;}
.pie-grupo{break-inside:avoid;page-break-inside:avoid;margin-top:13px;}
.total{display:flex;justify-content:space-between;gap:10px;align-items:center;background:#15243b;color:white;padding:11px 13px;border-radius:5px;border:1px solid #15243b;font-weight:bold;}
.total strong{font-size:22px;white-space:nowrap;}
.firmas{display:grid;grid-template-columns:1fr 1fr;gap:28px;text-align:center;margin:37px 12px 12px;}
.firma{border-top:1px solid #7f8a99;padding-top:6px;font-size:10px;}
.pie{border-top:1px solid #dce2e9;text-align:center;padding-top:7px;color:#607287;font-size:9px;}
@media(max-width:600px){.acciones{flex-wrap:wrap}.hoja{padding:18px 12px}.kpi strong{font-size:20px}.detalles small{font-size:8px}}
@media print{
    html,body{margin:0;padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .acciones{display:none!important}
    .hoja{width:auto;max-width:none;margin:0;padding:0;box-shadow:none}
    .marca,.cabecera,.kpis,.meta{break-inside:avoid}
    h2{break-after:avoid}
}

.marca{gap:9px;margin-bottom:8px}.logo{width:36px;height:36px;font-size:19px}.marca h1{font-size:18px}
.cabecera{padding:9px}.cabecera h1{font-size:21px}.cabecera p{margin-bottom:2px}.cabecera .fecha{font-size:12px}
.meta{margin:5px 0 8px}.kpis{margin-bottom:8px;gap:6px}.kpi{padding:6px 10px}.kpi strong{font-size:21px}
.grupo{margin-bottom:8px}h2{font-size:12px;margin-bottom:3px}td,th{padding:4px 6px;font-size:10px;line-height:1.25}
.resumen-cajas th:first-child{width:29%}.resumen-cajas td:not(:first-child),.resumen-cajas th:not(:first-child){text-align:right}
.nota-transferencia{font-size:9px;color:#607287;margin:4px 0 0;line-height:1.2}
.pie-grupo{margin-top:8px}.total{padding:7px 10px}.total strong{font-size:19px}.firmas{margin:24px 12px 8px}.pie{padding-top:4px}
.detalles .monto,.total strong{white-space:normal;overflow-wrap:anywhere}
</style></head><body>
<div class="acciones"><span>Vista previa · A4 vertical</span><div><button class="secundario" id="cerrar" type="button">Cerrar</button><button id="imprimir" type="button">Imprimir / guardar PDF</button></div></div>
<main class="hoja">
<header class="marca"><div class="logo">PA</div><div><h1>PRENDAS ANTTONELA</h1><p class="submarca">Tienda física · Control administrativo</p></div></header>
<section class="cabecera"><p>REPORTE DIARIO DE VENTAS</p><h1>${e(titulo)}</h1><p class="fecha">${e(r.fechaVista)}</p></section>
<div class="meta"><span>Administrador: ${e(administrador || "ADMIN")}</span><span>Generado: ${e(r.generado)}</span></div>
<section class="kpis"><div class="kpi"><span>Ventas realizadas</span><strong>${t.cantidad}</strong></div><div class="kpi ventas"><span>Total vendido</span><strong>${m(t.total)}</strong></div></section>
${!todas?`<section class="grupo"><h2>Resumen de medios de pago</h2><table class="pagos"><tbody>
${filaPago("Efectivo recibido",t.efectivo)}
${filaPago("Vuelto entregado",t.vuelto)}
${filaPago("Efectivo neto en caja",t.neto,"fila-neta")}
${filaPago("Yape",t.yape)}
${filaPago("Plin",t.plin)}
${filaPago("Otros",t.otros)}
${filaPago("TOTAL VENDIDO",t.total,"fila-total")}
<tr><td>Transferencia (sin desglose)</td><td>—</td></tr></tbody></table><p class="nota-transferencia">Transferencia incluida en Otros cuando se registró allí.</p></section>`:""}
${resumenCajas}
<section class="detalles"><h2>Detalle de ventas</h2><table><thead><tr><th>Hora / Nº de venta</th><th>Cliente</th>${todas?'<th class="caja">Caja</th>':""}<th class="monto">Importe</th></tr></thead><tbody>${filas||`<tr><td colspan="${todas?4:3}">Sin ventas registradas en la fecha seleccionada.</td></tr>`}</tbody></table></section>
<div class="pie-grupo"><div class="total"><span>TOTAL GENERAL</span><strong>${m(t.total)}</strong></div>
<div class="firmas"><div class="firma">Firma del cajero${todas?" / responsable de cajas":""}</div><div class="firma">Firma del administrador</div></div>
<footer class="pie">PRENDAS ANTTONELA · Documento de control interno</footer></div>
</main></body></html>`;
}

export function abrirVentanaReporteA4() {
    // The window is created synchronously from the administrator's button click.
    const ventana=window.open("","_blank");
    if(!ventana) throw new Error("Permita las ventanas emergentes para abrir el reporte A4.");
    ventana.opener=null;
    ventana.document.title="Preparando reporte A4";
    const mensaje=ventana.document.createElement("p");
    mensaje.textContent="Consultando todas las ventas y verificando los pagos...";
    mensaje.style.cssText="font:16px Arial;color:#15243b;margin:30px";
    ventana.document.body.replaceChildren(mensaje);
    return ventana;
}

export function mostrarReporteA4(ventana,r,administrador) {
    if(ventana.closed) return;
    ventana.document.open();
    ventana.document.write(htmlReporteA4(r,administrador));
    ventana.document.close();
    ventana.document.getElementById("imprimir").addEventListener("click",()=>{ventana.focus();ventana.print()});
    ventana.document.getElementById("cerrar").addEventListener("click",()=>ventana.close());
    ventana.focus();
}
