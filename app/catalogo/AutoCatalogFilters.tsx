"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import styles from "./catalogo.module.css";

export default function AutoCatalogFilters({ children }: { children: ReactNode }) {
  const router = useRouter();

  function navigate(form: HTMLFormElement, categoryChanged: boolean) {
    const query = new URLSearchParams();
    for (const [name, value] of new FormData(form)) {
      if (typeof value === "string" && value && !(categoryChanged && name === "subcategoria")) {
        query.set(name, value);
      }
    }
    const browsingSubcategories = form.elements.namedItem("subcategoria") && !query.has("subcategoria") && !query.has("q");
    const anchor = categoryChanged ? "" : browsingSubcategories ? "#subcategorias" : "#prendas-del-catalogo";
    router.push("/catalogo" + (query.size ? "?" + query : "") + anchor);
  }

  return (
    <form action="/catalogo" className={styles.catalogSort}
      onChange={event => {
        if (event.target instanceof HTMLSelectElement) navigate(event.currentTarget, event.target.name === "categoria");
      }}
      onSubmit={event => {
        event.preventDefault();
        navigate(event.currentTarget, false);
      }}>
      {children}
    </form>
  );
}
