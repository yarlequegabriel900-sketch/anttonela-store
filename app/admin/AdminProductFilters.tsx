"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { classificationKey } from "@/utils/catalog-classification";

type Status = "all" | "published" | "hidden";
type ProductRow = { id: string; search: string; published: boolean; content: ReactNode };

const Filters = createContext<{
  query: string;
  setQuery: (value: string) => void;
  status: Status;
  setStatus: (value: Status) => void;
} | null>(null);

export default function AdminProductFilters({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status>("all");
  return <Filters.Provider value={{ query, setQuery, status, setStatus }}>{children}</Filters.Provider>;
}

export function ProductStatusButton({ className, value, children }: {
  className: string; value: Status; children: ReactNode;
}) {
  const { status, setStatus } = useContext(Filters)!;
  return (
    <button type="button" className={className} aria-pressed={status === value}
      aria-controls="admin-product-results" onClick={() => setStatus(value)}>
      {children}
    </button>
  );
}

export function ProductSearch() {
  const { query, setQuery } = useContext(Filters)!;
  return (
    <label className="admin-products-search">
      <span aria-hidden="true">⌕</span>
      <input type="search" value={query} onChange={event => setQuery(event.target.value)}
        placeholder="Buscar por código, prenda o tela" aria-label="Buscar productos" />
    </label>
  );
}

export function ProductResults({ rows, pendingOnly }: { rows: ProductRow[]; pendingOnly: boolean }) {
  const { query, status } = useContext(Filters)!;
  const terms = classificationKey(query).split(" ").filter(Boolean);
  const matches = rows.filter(row =>
    (status === "all" || row.published === (status === "published")) &&
    terms.every(term => row.search.includes(term))
  );

  return (
    <div id="admin-product-results" className="admin-filter-results">
      <p role="status" className="admin-result-count">
        {matches.length === 1 ? "1 producto" : matches.length + " productos"}
      </p>
      {matches.length ? (
        <table className="admin-table">
          <thead><tr>
            <th>Producto</th><th>Tela</th><th>Precio unitario</th><th>Stock</th><th>Estado</th><th>Acciones</th>
          </tr></thead>
          <tbody>{matches.map(row => row.content)}</tbody>
        </table>
      ) : <p className="admin-empty">{pendingOnly && !rows.length
        ? "No hay productos pendientes de clasificación."
        : "No hay productos para esta selección."}</p>}
    </div>
  );
}
