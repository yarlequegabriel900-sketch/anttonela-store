"use client";

import { useRouter } from "next/navigation";
import { useRef, useTransition, type ReactNode } from "react";
import styles from "./catalogo.module.css";

export default function AutoCatalogFilters({ children, fabricsByCategory }: { children: ReactNode; fabricsByCategory: Record<string, string[]> }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const lastRequest = useRef("");

  function navigate(form: HTMLFormElement, categoryChanged: boolean) {
    const query = new URLSearchParams();
    for (const [name, value] of new FormData(form)) {
      if (typeof value === "string" && value && !(categoryChanged && name === "subcategoria")) {
        query.set(name, value);
      }
    }
    const category = query.get("categoria");
    const fabric = query.get("tela");
    if (categoryChanged && category && fabric && !fabricsByCategory[category]?.includes(fabric)) {
      query.delete("tela");
    }
    const browsingSubcategories = form.elements.namedItem("subcategoria") && !query.has("subcategoria") && !query.has("q");
    const anchor = categoryChanged ? "" : browsingSubcategories ? "#subcategorias" : "#prendas-del-catalogo";
    const href = "/catalogo" + (query.size ? "?" + query : "") + anchor;
    if (pending && lastRequest.current === href) return;
    lastRequest.current = href;
    startTransition(() => router.push(href));
  }

  return (
    <form action="/catalogo" className={styles.catalogSort} aria-busy={pending}
      onChange={event => {
        if (event.target instanceof HTMLSelectElement) navigate(event.currentTarget, event.target.name === "categoria");
      }}
      onSubmit={event => {
        event.preventDefault();
        navigate(event.currentTarget, false);
      }}>
      {children}
      <span role="status" className={styles.filterStatus}>{pending ? "Actualizando prendas…" : ""}</span>
    </form>
  );
}
