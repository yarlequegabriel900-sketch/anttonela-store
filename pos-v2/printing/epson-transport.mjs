import { aplicarDisenoEpsonV469 } from "./epson-design.mjs";
import { transporteTM2 } from "./epson-connection.mjs";
export function imprimirTicketEpsonTiendaV1(texto, callback, tm) {
  if (tm && tm.envioIniciadoTM2) return;
  if (tm) tm.envioIniciadoTM2=true;
  const responder = typeof callback === "function"
    ? callback : function() {};

  if (!window.epson || !window.epson.ePOSDevice) {
    responder(false, "SDK Epson Tienda no disponible");
    return;
  }

  let dispositivo = null, aperturaTM2=false;
  let impresora = null;
  let finalizado = false;

  const limite = setTimeout(function() {
    terminar(
      false,
      "Sin respuesta de Epson Tienda. Revisar papel y conexion."
    );
  }, 30000);

  function terminar(ok, mensaje) {
    if (finalizado) return;

    finalizado = true;
    clearTimeout(limite);

    try {
      if (impresora) {
        dispositivo.deleteDevice(impresora, function() {
          try {
            dispositivo.disconnect();
          } catch (e) {}
        });
      } else {
        dispositivo.disconnect();
      }
    } catch (e) {}

    responder(ok, mensaje);
  }

  try {
    if (tm && tm.marca) tm.marca("conexion");
    transporteTM2(tm,"192.168.1.55",function(previo) {
      if(finalizado){ if(previo) previo.disconnect(); return; }
      dispositivo=previo || new epson.ePOSDevice();
      function conectarTM2(resultado) {
        if (finalizado || aperturaTM2) return;
        aperturaTM2=true;
        try {
        if (finalizado) return;

        if (tm && tm.marca) tm.marca("conectada");
        if (resultado !== "OK" &&
            resultado !== "SSL_CONNECT_OK") {
          terminar(false, "Conexion Epson Tienda: " + resultado);
          return;
        }

        dispositivo.createDevice(
          "local_printer",
          dispositivo.DEVICE_TYPE_PRINTER,
          { crypto: false, buffer: false },
          function(obj, estado) {
            if (finalizado || impresora) return;

            if (tm && tm.marca) tm.marca("abierta");
            if (estado !== "OK" || !obj) {
              terminar(false, "Dispositivo Epson Tienda: " + estado);
              return;
            }

            impresora = obj;
            impresora.timeout = 20000;

            impresora.onreceive = function(r) {
              if (tm && tm.marca) tm.marca("respuesta");
              terminar(
                r && r.success === true,
                r && r.success === true
                  ? "Ticket aceptado por Epson Tienda"
                  : "Error Epson Tienda: " +
                    (r && r.code ? r.code : "desconocido")
              );
            };

            impresora.onerror = function(e) {
              terminar(
                false,
                "Error Epson Tienda: " + JSON.stringify(e)
              );
            };

            try {
              aplicarDisenoEpsonV469(impresora,texto);
              impresora.addFeedLine(3);
              impresora.addCut(impresora.CUT_FEED);
              if (tm && tm.marca) tm.marca("envio");
              impresora.send();
            } catch (e) {
              terminar(false, e.message);
            }
          }
        );
        } catch(e){terminar(false,e.message);}
      }
      if(previo) conectarTM2("OK");
      else dispositivo.connect("192.168.1.55",8043,conectarTM2);
    },terminar);
  } catch (e) {
    terminar(false, e.message);
  }
}

