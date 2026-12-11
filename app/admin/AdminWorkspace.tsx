import Link from "next/link";
import type { ReactNode } from "react";
import AdminSessionGuard from "./AdminSessionGuard";
import "./campanas/campanas.css";

const sections = [
  ["/admin", "Productos"],
  ["/admin/nuevo", "Agregar producto"],
  ["/admin/pedidos", "Pedidos"],
  ["/admin/campanas", "Mis campañas"],
  ["/admin/metricas", "Métricas de venta"],
  ["/admin/historial", "Historial"],
  ["/catalogo", "Ver catálogo"],
] as const;

export default function AdminWorkspace({ current, title, children }: {
  current: "/admin/campanas" | "/admin/metricas";
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="business-admin">
      <AdminSessionGuard />
      <aside className="business-sidebar">
        <Link className="business-brand" href="/admin">Prendas <strong>Anttonela</strong></Link>
        <nav aria-label="Panel administrativo">
          {sections.map(([href, label]) => (
            <Link key={href} href={href} aria-current={href === current ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
      </aside>
      <main className="campaign-admin">
        <header className="business-heading"><h1>{title}</h1></header>
        {children}
      </main>
    </div>
  );
}
