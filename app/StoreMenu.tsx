"use client";

import Link from "next/link";
import Image from "next/image";
import { useId, useRef, useState } from "react";
import styles from "./page.module.css";

export default function StoreMenu({ categories }: {
  categories: ReadonlyArray<{ name: string; href: string; image?: string }>;
}) {
  const menu = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [selected, setSelected] = useState<(typeof categories)[number] | null>(null);
  const close = () => menu.current?.close();

  return (
    <div className={styles.menu}>
      <button type="button" className={styles.menuTrigger} aria-haspopup="dialog"
        onClick={() => menu.current?.showModal()}>
        <span aria-hidden="true">☰</span> Menú
      </button>
      <dialog ref={menu} className={styles.menuPanel} aria-labelledby={titleId} onClose={() => setSelected(null)}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
          if (event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom) close();
        }}>
        <div className={styles.menuHeading}>
          <h2 id={titleId}>{selected?.name ?? "Explora Anttonela"}</h2>
          <button type="button" onClick={close} aria-label="Cerrar menú">×</button>
        </div>
        {selected ? (
          <nav key={selected.href} className={styles.menuContents} aria-label={selected.name}>
            <button type="button" className={styles.menuBack} onClick={() => setSelected(null)}>← Volver a categorías</button>
            {selected.image && (
              <Image className={styles.menuImage} src={selected.image} alt=""
                width={300} height={210} />
            )}
            <Link href={selected.href} className={styles.menuView} onClick={close}>
              Ver colección de {selected.name}
            </Link>
          </nav>
        ) : <nav key="categories" className={styles.menuContents} aria-label="Colecciones y servicios">
          <ul>
            <li><Link href="/catalogo" onClick={close}>Todo el catálogo</Link></li>
            {categories.map(category => (
              <li key={category.href}>
                <button type="button" className={styles.menuCategory} onClick={() => setSelected(category)}>
                  {category.name}<span aria-hidden="true">›</span>
                </button>
              </li>
            ))}
          </ul>
          <ul>
            <li><Link href="/mi-cuenta" onClick={close}>Mi cuenta</Link></li>
            <li><Link href="/mis-pedidos" onClick={close}>Mis pedidos</Link></li>
            <li><Link href="/#como-comprar" onClick={close}>Cómo comprar</Link></li>
          </ul>
        </nav>}
      </dialog>
    </div>
  );
}
