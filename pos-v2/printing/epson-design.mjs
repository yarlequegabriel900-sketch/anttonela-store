export function aplicarDisenoEpsonV469(impresora,texto) {
    const nl = String.fromCharCode(10);
    const lineas = String(texto).split(nl);
    const center = impresora.ALIGN_CENTER;
    const left = impresora.ALIGN_LEFT;

    function estilo(negrita,tamano) {
        impresora.addTextStyle(false,false,negrita,impresora.COLOR_1);
        impresora.addTextSize(tamano,tamano);
    }

    function centrado(t,negrita,tamano) {
        impresora.addTextAlign(center);
        estilo(negrita,tamano);
        impresora.addText(t+nl);
        estilo(false,1);
        impresora.addTextAlign(left);
    }

    const identificador = lineas.find(l =>
        l.toUpperCase().startsWith("VENTA:") ||
        l.toUpperCase().startsWith("PEDIDO:")
    );

    if (!identificador) {
        impresora.addText(String(texto));
        return;
    }

    const id = identificador.slice(identificador.indexOf(":")+1).trim();

    lineas.forEach(function(l) {
        const t = l.trim();
        if (!t) return;

        if (t === "PRENDAS ANTTONELA") {
            centrado(t,true,2);
            return;
        }

        if (t === "TIENDA FISICA" ||
            t === "CONSTANCIA INTERNA MAYORISTA") {
            centrado(t,true,1);
            centrado("Agustin Gamarra 1331, La Victoria",false,1);
            return;
        }

        if (t === "HOY AHORRASTE") {
            centrado(t,true,2);
            return;
        }

        if (t.startsWith("S/") && t.endsWith("%)")) {
            centrado(t,true,2);
            return;
        }

        if (t === "CONSTANCIA INTERNA DE VENTA" ||
            t === "NO VALIDA COMO COMPROBANTE SUNAT" ||
            t === "GRACIAS POR SU COMPRA") {
            centrado(t,false,1);
            return;
        }

        if (t.startsWith("TOTAL:")) {
            centrado(t,true,2);
            return;
        }

        impresora.addText(l+nl);
    });

    impresora.addTextAlign(center);

    if (/^[A-Z0-9-]+$/.test(id)) {
        impresora.addBarcode(
            identificador.toUpperCase().startsWith("VENTA:") ? id : "{B"+id,
            identificador.toUpperCase().startsWith("VENTA:")
                ? impresora.BARCODE_CODE39
                : impresora.BARCODE_CODE128,
            impresora.HRI_NONE,
            impresora.FONT_A,
            identificador.toUpperCase().startsWith("VENTA:") ? 1 : 2,
            64
        );
        impresora.addText(id+nl);
    }

    impresora.addFeedLine(1);

    const canvas = document.createElement("canvas");
    canvas.width = 384;
    canvas.height = 52;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "white";
    ctx.fillRect(0,0,384,52);
    ctx.fillStyle = "black";

    [28,356].forEach(function(x) {
        [0,10,20].forEach(function(y) {
            ctx.beginPath();
            ctx.moveTo(x,y);
            ctx.lineTo(x-14,y+24);
            ctx.lineTo(x+14,y+24);
            ctx.fill();
        });
        ctx.fillRect(x-3,43,6,8);
    });

    ctx.font = "bold 28px Arial";
    ctx.textAlign = "center";
    ctx.fillText("FELIZ NAVIDAD",192,34);

    impresora.addImage(ctx,0,0,384,52,
        impresora.COLOR_1,impresora.MODE_MONO);

    centrado("FELICES FIESTAS",true,1);

    impresora.addTextAlign(center);
    impresora.addSymbol(
        "https://catalogo-anttonela.pages.dev/",
        impresora.SYMBOL_QRCODE_MODEL_2,
        impresora.LEVEL_M,5,0,0
    );

    impresora.addFeedLine(1);
    centrado("NUESTRO CATALOGO",true,1);
}
