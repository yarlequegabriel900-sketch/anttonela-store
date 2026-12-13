export type SubcategoryOption = { slug: string; name: string; sort_order: number };

const aliases: Record<string, string> = {
  polo: "polos", pantalon: "pantalones", interior: "interiores", short: "shorts",
  camisa: "camisas", vestido: "vestidos", blusa: "blusas", conjunto: "conjuntos",
  gorra: "gorras", media: "medias", correa: "correas",
};

export function classificationKey(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase().replace(/\s+/gu, " ");
}

export function subcategoryKey(value: string) {
  const key = classificationKey(value);
  return Object.hasOwn(aliases, key) ? aliases[key] : key;
}

export function canonicalSubcategories(options: SubcategoryOption[]) {
  const byKey = new Map<string, SubcategoryOption>();
  for (const option of options) {
    const key = subcategoryKey(option.name);
    const current = byKey.get(key);
    if (!current || (current.slug !== key && option.slug === key)) byKey.set(key, option);
  }
  return [...byKey.values()].sort((a, b) => a.sort_order - b.sort_order);
}
