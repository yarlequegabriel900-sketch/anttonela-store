
/**
 * PRENDAS ANTTONELA
 * Reglas de precio mayorista por código.
 *
 * 3 a 11 unidades: + S/ 0.50 por unidad.
 * 12 o más: precio base.
 * Pedido completo: mínimo 12 unidades entre todos los códigos.
 */

export const MINIMO_POR_CODIGO = 3;
export const MINIMO_POR_PEDIDO = 12;
export const RECARGO_UNIDAD = 0.50;

export function precioUnitarioMayorista(
  precioBase: number,
  cantidad: number
): number {
  if (!Number.isFinite(precioBase) || precioBase <= 0) {
    return 0;
  }

  const centimos = Math.round(precioBase * 100);

  return (
    centimos + (cantidad >= 12 ? 0 : 50)
  ) / 100;
}

export function subtotalMayorista(
  precioBase: number,
  cantidad: number
): number {
  if (!Number.isInteger(cantidad) || cantidad < 0) {
    return 0;
  }

  const precio = precioUnitarioMayorista(
    precioBase,
    cantidad
  );

  return Math.round(precio * cantidad * 100) / 100;
}

export function faltantesPedido(
  totalUnidades: number
): number {
  return Math.max(0, MINIMO_POR_PEDIDO - totalUnidades);
}
