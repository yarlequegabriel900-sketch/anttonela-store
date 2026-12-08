import Link from "next/link";
import ImprimirFicha from "./ImprimirFicha";
import styles from "./ficha.module.css";

const estadosConFicha = ["confirmed", "preparing", "shipped"];

export function enlaceFichaPedido(id: string, estado: string) {
  return estadosConFicha.includes(estado) ? `/admin/pedidos/${id}?ficha=1` : null;
}

const soles = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" });
const fechaLima = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  dateStyle: "short",
  timeStyle: "short",
});

type Props = {
  href: string;
  impresionAutomatica: boolean;
  numero: string;
  estado: string;
  confirmado: string | null;
  campos: Array<[string, string | null]>;
  items: Array<{
    id: string;
    product_code: string | null;
    product_name: string;
    quantity_units: number;
    subtotal: number;
  }>;
  total: number;
};

export default function FichaPedido({
  href, impresionAutomatica, numero, estado, confirmado, campos, items, total,
}: Props) {
  const unidades = items.reduce((sum, item) => sum + Number(item.quantity_units), 0);

  return (
    <main className={styles.page}>
      <nav className={styles.actions} aria-label="Acciones de la ficha">
        <Link href={href}>Volver al pedido</Link>
        <ImprimirFicha automatica={impresionAutomatica} volverA={href} />
      </nav>
      <article className={styles.sheet}>
        <header className={styles.header}>
          <div>
            <p className={styles.brand}>PRENDAS ANTTONELA</p>
            <h1>Ficha interna de pedido</h1>
          </div>
          <div className={styles.number}>
            <strong>{numero}</strong>
            <span>{estado}</span>
            {confirmado && <span>{fechaLima.format(new Date(confirmado))}</span>}
          </div>
        </header>

        <div className={styles.details}>
          {[
            { titulo: "Cliente", inicio: 0, fin: 3 },
            { titulo: "Despacho", inicio: 3, fin: campos.length },
          ].map(({ titulo, inicio, fin }) => (
            <section key={titulo}>
              <h2>{titulo}</h2>
              <dl className={styles.fields}>
                {campos.slice(inicio, fin).map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value || "—"}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>

        <section>
          <h2>Prendas del pedido</h2>
          <table className={styles.items}>
            <thead>
              <tr>
                <th scope="col">Código</th>
                <th scope="col">Descripción</th>
                <th scope="col">Cant.</th>
                <th scope="col">P. unit.</th>
                <th scope="col">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const cantidad = Number(item.quantity_units);
                const subtotal = Number(item.subtotal);
                return (
                  <tr key={item.id}>
                    <td>{item.product_code || "—"}</td>
                    <td>{item.product_name}</td>
                    <td>{cantidad}</td>
                    <td>{cantidad > 0 ? soles.format(subtotal / cantidad) : "—"}</td>
                    <td>{soles.format(subtotal)}</td>
                  </tr>
                );
              })}
              {items.length === 0 && <tr><td colSpan={5}>Sin prendas registradas.</td></tr>}
            </tbody>
          </table>
          <div className={styles.totals}>
            <span>Total de prendas <strong>{unidades}</strong></span>
            <span>Total del pedido <strong>{soles.format(total)}</strong></span>
          </div>
        </section>

        <section className={styles.checks}>
          <h2>Control de preparación</h2>
          <p className={styles.checklist}><span>☐ Prendas verificadas</span><span>☐ Paquete listo</span></p>
          <div className={styles.signoff}>
            <span>Preparado por</span>
            <span>Firma</span>
            <span>Bultos</span>
          </div>
        </section>
        <footer>Documento interno. No válido como comprobante de pago.</footer>
      </article>
    </main>
  );
}