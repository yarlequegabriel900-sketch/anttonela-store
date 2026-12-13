const icons: Record<string, string> = {
  varon: "👕", dama: "👗", nino: "👕", nina: "👗", accesorios: "🧢",
  polos: "👕", pantalones: "👖", interiores: "🩲", shorts: "🩳",
  camisas: "👔", "bividis-tank": "🎽", vestidos: "👗", blusas: "👚",
  conjuntos: "🧥", gorras: "🧢", medias: "🧦", correas: "➰",
};

export function categoryIcon(slug: string) {
  return icons[slug.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim()] ?? "🏷️";
}
