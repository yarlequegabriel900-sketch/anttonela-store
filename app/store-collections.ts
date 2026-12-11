export const collections = [
  {
    name: "Dama",
    className: "dama",
    href: "/catalogo?categoria=dama",
  },
  {
    name: "Varón",
    className: "varon",
    href: "/catalogo?categoria=varon",
  },
  {
    name: "Niña",
    className: "nina",
    href: "/catalogo?categoria=nina",
  },
  {
    name: "Niño",
    className: "nino",
    href: "/catalogo?categoria=nino",
  },
] as const;


export const categoryLinks: ReadonlyArray<{ name: string; href: string; image?: string }> = [...collections.map(category => ({ ...category, image: "/colecciones/" + category.className + ".webp" })), { name: "Accesorios", href: "/catalogo?categoria=accesorios" }];
