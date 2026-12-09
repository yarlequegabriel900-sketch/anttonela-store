import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./legal.module.css";

export function LegalLinks() {
  return (
    <nav className={styles.links} aria-label="Políticas de la tienda">
      <Link href="/politica-de-privacidad">Política de Privacidad</Link>
      <Link href="/politica-de-cookies">Política de Cookies</Link>
    </nav>
  );
}

export default function LegalPage({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/">PRENDAS ANTTONELA</Link>
        <Link href="/catalogo">Volver al catálogo</Link>
      </header>
      <article className={styles.article}>
        <h1>{title}</h1>
        <p className={styles.intro}>{description}</p>
        {children}
      </article>
      <footer className={styles.footer}><LegalLinks /></footer>
    </main>
  );
}
