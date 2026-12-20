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

export function htmlReporteA4(r, administrador, bloqueCierre="") {
    // POS_A4_DASHBOARD_V2: summary only; full sales remain in the stored report and history.
    const e=escapeHtml,m=moneda,t=r.resumen,todas=r.alcance==="TODAS",cierre=Boolean(bloqueCierre);
    const titulo=cierre?"CIERRE DE CAJA CENTRAL":todas?"CONSOLIDADO GENERAL":r.alcance;
    const alcance=todas?"Todas las cajas":r.alcance;
    const kpi=(label,valor,clase="")=>`<div class="kpi ${clase}"><span>${label}</span><strong>${valor}</strong></div>`;
    const campos=[["Ventas","cantidad"],["Efectivo recibido","efectivo"],["Vuelto entregado","vuelto"],["Efectivo neto","neto"],["Yape","yape"],["Plin","plin"],["Otros (incl. transf.)","otros"],["TOTAL VENDIDO","total"]];
    const columnas=todas?CAJAS:[r.alcance];
    const valor=(obj,k)=>k==="cantidad"?obj[k]:m(obj[k]);
    const filas=campos.map(([label,k])=>`<tr class="${k==="total"?"fila-total":k==="neto"?"fila-neta":""}"><td>${label}</td>${todas?columnas.map(c=>`<td>${valor(r.porCaja[c],k)}</td>`).join(""):""}<td>${valor(t,k)}</td></tr>`).join("");
    const medios=[["Efectivo",t.neto,"#08754c"],["Yape",t.yape,"#793ba9"],["Plin",t.plin,"#087f96"],["Otros",t.otros,"#64748b"]];
    const porcentaje=v=>t.total===0n?0:Number(v*1000n/t.total)/10;
    const barra=t.total>0n?`<div class="barra">${medios.filter(x=>x[1]>0n).map(([nombre,v,color])=>`<div style="background:${color};flex:${porcentaje(v)}" title="${nombre}"></div>`).join("")}</div>`:"";
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(titulo)} | ${e(r.fecha)}</title>
<style>
@page{size:A4 portrait;margin:12mm}
*{box-sizing:border-box} :root{color-scheme:light;font-family:Arial,Helvetica,sans-serif;color:#17263d;font-size:12px}
body{margin:0;background:#edf2f5;line-height:1.35}
.acciones{max-width:210mm;padding:0 12px;margin:12px auto;display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap}
.acciones button{background:#08754c;border:0;border-radius:6px;color:#fff;cursor:pointer;font:inherit;font-size:13px;font-weight:bold;padding:10px 14px}
.acciones .secundario{background:#fff;color:#17263d;border:1px solid #c8d5df}
.hoja{width:210mm;max-width:100%;padding:12mm;margin:0 auto 20px;background:white;box-shadow:0 2px 12px #15243b20}
.marca{display:flex;align-items:center;gap:10px;margin-bottom:9px}
.logo{width:38px;height:38px;display:grid;place-items:center;flex-shrink:0;background:#f7ded3;color:#694238;border-radius:7px;font-size:20px;font-weight:900}
.marca h1{font-size:18px;letter-spacing:.2px;line-height:1.2;margin:0}.marca p{font-size:10px;margin:2px 0;color:#607287}
.cabecera{background:#15243b;color:white;border-radius:6px;padding:11px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px}
.cabecera h1{font-size:21px;margin:0;line-height:1.15}.cabecera p{font-size:11px;color:#dbe5ee;margin:3px 0 0}
.cabecera b{font-size:14px;white-space:nowrap}
.meta{font-size:10px;color:#607287;display:flex;justify-content:space-between;flex-wrap:wrap;gap:3px 10px;margin:6px 0 9px}
.kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:6px}
.kpi{border:1px solid #dbe3e9;border-radius:6px;padding:8px 10px;background:#f3f6f8;min-width:0}
.kpi span{display:block;color:#506279;font-size:10px}.kpi strong{display:block;font-size:19px;line-height:1.3;overflow-wrap:anywhere}
.kpi.positivo{background:#e5f5ed;border-color:#b9ddc8;color:#08754c}.kpi.yape{background:#f5effb;color:#7336a0}.kpi.plin{background:#eaf7fa;color:#087f96}
.kpi.alerta{background:#fceeed;color:#9c2525;border-color:#edcecc}.kpi.sobrante{background:#fff5df;color:#805818;border-color:#eddbb6}
.barra{height:7px;display:flex;border-radius:4px;overflow:hidden;margin:0 0 10px}
h2{font-size:12px;margin:0 0 4px;color:#17263d}
.grupo{margin:0 0 10px;break-inside:avoid;page-break-inside:avoid}
table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:10.5px}
td,th{border-bottom:1px solid #dce3ea;padding:5px 6px;line-height:1.2;overflow-wrap:anywhere;vertical-align:middle}
th{font-size:10px;background:#eef2f6;color:#43566a;text-align:left}td:not(:first-child),th:not(:first-child){text-align:right;font-variant-numeric:tabular-nums}
td:last-child{font-weight:bold}.resumen-cajas th:first-child{width:28%}.resumen-una th:first-child{width:66%}
.fila-neta{background:#edf7f1;color:#08754c;font-weight:bold}.fila-total{background:#eef2f6;color:#15243b;font-weight:bold;border-top:2px solid #d0dae4}
.nota{font-size:9px;color:#607287;margin:5px 0 0;line-height:1.25}
.cuadre table td:first-child{width:65%}
.cuadre .kpis{margin-top:7px}
.firmas{display:grid;grid-template-columns:1fr 1fr;gap:28px;text-align:center;margin:25px 12px 10px}
.firma{border-top:1px solid #8493a1;padding-top:5px;font-size:10px}
.pie{border-top:1px solid #dce3ea;text-align:center;padding-top:6px;color:#607287;font-size:9px}
.pie-grupo,.kpis,.cabecera,.marca{break-inside:avoid;page-break-inside:avoid}
tr{break-inside:avoid;page-break-inside:avoid}thead{display:table-header-group}
@media(max-width:600px){.hoja{padding:14px 10px}.kpi{padding:6px}.kpi strong{font-size:15px}.cabecera h1{font-size:17px}}
@media print{html,body{margin:0;padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}.acciones{display:none!important}.hoja{width:auto;max-width:none;margin:0;padding:0;box-shadow:none}.kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.kpi strong{font-size:19px}}
</style></head><body>
<div class="acciones"><span>Vista previa · A4 vertical · Resumen</span><div><button class="secundario" id="cerrar" type="button">Cerrar</button> <button id="imprimir" type="button">Imprimir / guardar PDF</button></div></div>
<main class="hoja">
<header class="marca"><div class="logo">PA</div><div><h1>PRENDAS ANTTONELA</h1><p>Tienda física · Administración</p></div></header>
<section class="cabecera"><div><h1>${e(titulo)}</h1><p>${e(alcance)}</p></div><b>${e(r.fechaVista)}</b></section>
<div class="meta"><span>Administrador: ${e(administrador||"ADMIN")}</span><span>Consulta: ${e(r.generado)}</span></div>
<section class="kpis">
${kpi("TOTAL VENDIDO",m(t.total),"positivo")}${kpi("VENTAS REALIZADAS",t.cantidad)}${kpi("EFECTIVO NETO",m(t.neto),"positivo")}
${kpi("YAPE",m(t.yape),"yape")}${kpi("PLIN",m(t.plin),"plin")}${kpi("OTROS",m(t.otros))}
</section>
${barra}
<section class="grupo"><h2>${todas?"Resumen por punto de venta":"Resumen de medios de pago"}</h2>
<table class="${todas?"resumen-cajas":"resumen-una"}"><thead><tr><th>Medio de pago</th>${todas?columnas.map(c=>`<th>${e(c)}</th>`).join(""):""}<th>Total</th></tr></thead><tbody>${filas}</tbody></table>
<p class="nota">Transferencias sin desglose independiente: incluidas en Otros cuando se registraron allí.</p></section>
${bloqueCierre}
<div class="pie-grupo"><div class="firmas"><div class="firma">${cierre?"Firma del responsable de caja central":"Firma del responsable"}</div><div class="firma">Firma del administrador</div></div>
<footer class="pie">PRENDAS ANTTONELA · Control interno · Detalle de ventas disponible en el historial.</footer></div>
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
