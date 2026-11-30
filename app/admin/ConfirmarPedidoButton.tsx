
"use client";

type Props = {
  orderNumber: string;
};

export default function ConfirmarPedidoButton({
  orderNumber,
}: Props) {
  function confirmarPago(
    e: React.MouseEvent<HTMLButtonElement>
  ) {
    const confirmado = window.confirm(
      `¿CONFIRMAR PAGO DEL PEDIDO ${orderNumber}?\n\n` +
      `Verifica que el dinero haya ingresado realmente a la cuenta de PRENDAS ANTTONELA.\n\n` +
      `Al continuar, el pago quedará confirmado y las prendas se descontarán definitivamente del inventario.\n\n` +
      `¿Confirmas que recibiste el pago?`
    );

    if (!confirmado) {
      e.preventDefault();
    }
  }

  return (
    <button
      type="submit"
      className="admin-confirm-order-button"
      onClick={confirmarPago}
    >
      CONFIRMAR PAGO
    </button>
  );
}
