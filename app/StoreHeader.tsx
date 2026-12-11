import Form from "next/form";
import Link from "next/link";
import StoreMenu from "./StoreMenu";
import StoreAccount from "./StoreAccount";
import { categoryLinks } from "./store-collections";
import styles from "./page.module.css";

type Props = {
  catalog?: boolean;
  query?: string;
  activeCategory?: string;
  campaign?: string;
  sort?: string;
  categories?: ReadonlyArray<{ name: string; href: string; image?: string }>;
  activeHref?: string;
};

export default function StoreHeader({ catalog, query, activeCategory, campaign, sort, categories = categoryLinks, activeHref }: Props) {
  return (
    <div className={catalog ? styles.catalogStoreHeader : undefined}>
      <div className={styles.announcement}>
        MODA MAYORISTA · GAMARRA · ENVÍOS A TODO EL PERÚ
      </div>

      <header className={styles.header}>
        <div className={styles.headerIdentity}>
          <Link href="/" className={styles.brand} aria-label="Prendas Anttonela, inicio">
            <span>PRENDAS</span>
            <strong>ANTTONELA</strong>
          </Link>
          <StoreMenu categories={categories} />
        </div>

        <Form action="/catalogo" role="search" aria-label="Buscar en Anttonela" className={styles.homeSearch} prefetch={false}>
          {activeCategory && <input type="hidden" name="categoria" value={activeCategory} />}
          {campaign && <input type="hidden" name="campana" value={campaign} />}
          {sort && <input type="hidden" name="orden" value={sort} />}
          <input type="search" name="q" defaultValue={query} aria-label="Busca por código, prenda o tela"
            placeholder="Busca por código, prenda o tela" maxLength={100} required={!catalog} />
          <button type="submit"><span className={styles.searchIcon} aria-hidden="true" />Buscar</button>
        </Form>

        <div className={styles.headerTools}>
          <Link href="/mis-pedidos" className={styles.ordersLink}>Mis pedidos</Link>
          <StoreAccount />
          <Link href="/carrito">Mi carrito</Link>
        </div>

        {catalog && <nav className={styles.navigation} aria-label="Categorías del catálogo">
          {categories.map(category => (
            <Link key={category.href} href={category.href} aria-current={category.href === activeHref ? "page" : undefined}>{category.name}</Link>
          ))}
        </nav>}
      </header>
    </div>
  );
}
