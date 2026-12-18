export function anticiparEpsonTM2(tm,ip) {
  if (!window.epson || !window.epson.ePOSDevice || tm.cerrado) return;
  let dev,estado="pendiente",entregar=null,limite;
  function soltar() {
    if (estado==="entregada" || estado==="cerrada") return;
    estado="cerrada";
    clearTimeout(limite);
    try { dev.disconnect(); } catch(_) {}
    if (entregar) entregar(null);
  }
  function usar() {
    if (estado!=="lista" || !entregar) return;
    estado="entregada";
    clearTimeout(limite);
    entregar(dev);
  }
  try {
    dev=new window.epson.ePOSDevice();
    limite=setTimeout(soltar,ip==="192.168.1.55"?30000:15000);
    tm.cancelar=soltar;
    tm.reserva={ip:ip,tomar:function(fn){
      if (estado==="cerrada") return fn(null);
      entregar=fn;
      usar();
    }};
    dev.connect(ip,8043,function(r){
      if (estado==="cerrada") {try{dev.disconnect();}catch(_){} return;}
      if (estado!=="pendiente") return;
      if (r!=="OK" && r!=="SSL_CONNECT_OK") return soltar();
      estado="lista";
      usar();
    });
  } catch(_) { soltar(); }
}
export function transporteTM2(tm,ip,recibir,fallar) {
  const previo=tm && tm.reserva;
  let notificado=false;
  function listo(dev){
    if(notificado) return;
    notificado=true;
    try { recibir(dev); } catch(e){ fallar(false,e.message); }
  }
  if (previo && previo.ip===ip) {
    tm.reserva=null;
    previo.tomar(listo);
  } else listo(null);
}

function iniciarMedicionTM() {
  const t = {inicio: performance.now()};
  return {
    cancelar: function(){},
    marca: function(k) { t[k]=performance.now(); },
    fin: function(id,ok) {
      this.cerrado=true; this.cancelar();
      if (!id || t.fin !== undefined) return;
      t.fin=performance.now();
      function d(a,b) {
        return t[a]===undefined || t[b]===undefined ? null : Math.round(t[b]-t[a]);
      }
      const valores=[d("inicio","cobro"), d("cobro","prep"), d("prep","creado"),
        null, t.creado===undefined ? d("prep","texto") : null,
        d("conexion","conectada"), d("conectada","abierta"), d("abierta","envio"),
        d("envio","respuesta"), d("inicio","fin")];
      setTimeout(function(){
        try {
          google.script.run.withFailureHandler(function(){console.warn("TM sin registro");})
            .guardarTMV1(id,ok===true,valores);
        } catch (_) {console.warn("TM sin registro");}
      },0);
    }
  };
}
