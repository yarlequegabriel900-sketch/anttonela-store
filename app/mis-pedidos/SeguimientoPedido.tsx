function estadoPedido(status: string) {
  const estados: Record<string, string> = {
    pending: "PENDIENTE DE PAGO",
    reserved: "PENDIENTE DE PAGO",
    confirmed: "PAGO CONFIRMADO",
    processing: "EN PROCESO",
    preparing: "ESTAMOS PREPARANDO TU PEDIDO",
    ready_to_ship: "LISTO PARA DESPACHO",
    shipped: "ENVIADO",
    cancelled: "ANULADO",
    expired: "RESERVA VENCIDA",
  };

  return estados[status] || status.toUpperCase();
}

const etapasPedido = [
  "PENDIENTE DE PAGO",
  "PAGO CONFIRMADO",
  "EN PROCESO",
  "ESTAMOS PREPARANDO TU PEDIDO",
  "LISTO PARA DESPACHO",
  "ENVIADO",
];

function indiceEtapaPedido(status: string) {
  const indices: Record<string, number> = {
    pending: 0,
    reserved: 0,
    confirmed: 1,
    processing: 2,
    preparing: 3,
    ready_to_ship: 4,
    shipped: 5,
  };

  return indices[status] ?? -1;
}


export default function SeguimientoPedido({ status }: { status: string }) {
  const etapaActual = indiceEtapaPedido(status);

  if (etapaActual < 0) {
    return (
      <div
        role="status"
        style={{
          margin: "20px 0",
          padding: 18,
          border: "1px solid #e2cfc5",
          background: "#faf3ed",
          borderRadius: 10,
        }}
      >
        <strong style={{ color: "#8b4428" }}>
          {estadoPedido(status)}
        </strong>
        <p style={{ margin: "8px 0 0", fontSize: 13 }}>
          {status === "cancelled"
            ? "Este pedido fue anulado."
            : status === "expired"
              ? "Esta reserva anterior venció. Consulta con tu asesor."
              : "Consulta con tu asesor el estado de este pedido."}
        </p>
      </div>
    );
  }

  return (
    <section
      aria-label="Seguimiento del pedido"
      style={{
        margin: "22px 0",
        padding: "20px 16px",
        border: "1px solid #e9dfd5",
        borderRadius: 12,
        background: "#fcfaf7",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 22,
        }}
      >
        <span
          style={{
            fontSize: 11,
            letterSpacing: 1.4,
            color: "#927853",
            fontWeight: 700,
          }}
        >
          SEGUIMIENTO DEL PEDIDO
        </span>

        <strong style={{ fontSize: 12, color: "#30231c" }}>
          {estadoPedido(status)}
        </strong>
      </div>

      <div style={{ overflowX: "auto" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(6, minmax(140px, 1fr))",
            minWidth: 840,
          }}
        >
          {etapasPedido.map((etapa, index) => {
            const completada = index < etapaActual;
            const actual = index === etapaActual;
            const alcanzada = index <= etapaActual;

            return (
              <div
                key={etapa}
                style={{ paddingRight: 8 }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <span
                    style={{
                      width: 30,
                      height: 30,
                      flexShrink: 0,
                      borderRadius: "50%",
                      display: "grid",
                      placeItems: "center",
                      background: alcanzada
                        ? "#30231c"
                        : "#ffffff",
                      color: alcanzada
                        ? "#ffffff"
                        : "#a99b8e",
                      border: alcanzada
                        ? "1px solid #30231c"
                        : "1px solid #dccfc2",
                      fontSize: 12,
                      fontWeight: 700,
                    }}
                  >
                    {completada ? "✓" : index + 1}
                  </span>

                  {index < etapasPedido.length - 1 && (
                    <div
                      style={{
                        height: 2,
                        flex: 1,
                        background: completada
                          ? "#a88858"
                          : "#e5dacf",
                      }}
                    />
                  )}
                </div>

                <p
                  style={{
                    margin: "12px 0 0",
                    fontSize: 11,
                    lineHeight: 1.5,
                    fontWeight: actual ? 700 : 500,
                    color: alcanzada
                      ? "#30231c"
                      : "#9b9087",
                  }}
                >
                  {etapa}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {status === "reserved" && (
        <p
          style={{
            fontSize: 12,
            color: "#776c64",
            margin: "18px 0 0",
          }}
        >
          Tus prendas están reservadas. Coordina el pago
          con tu asesor para confirmar la compra.
        </p>
      )}
    </section>
  );
}
