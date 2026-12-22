type Product = {
  id: string;
  code: string;
  product_images: { image_url: string | null }[] | null;
};

type Panorama = {
  id: string;
  productId: string;
  sourceImageUrl: string | null;
  updatedAt: string;
  desktop: string;
  mobile: string;
};

type Slide = {
  id: string;
  desktop: string;
  mobile: string;
};

// Compare storage objects rather than URL encoding or image transformation parameters.
function sourceKey(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const decoded = decodeURIComponent(parsed.pathname);
    const path = decoded.replace("/storage/v1/render/image/public/", "/storage/v1/object/public/");
    return parsed.origin + path;
  } catch {
    return url;
  }
}

// Legacy panoramas whose exact principal and beige composition were checked visually.
// Match both immutable object paths; a changed principal or revision requires a new verification.
const verifiedLegacy: Record<string, [string, string]> = {
  A0905: ["475da535-bb1f-4f9c-a40c-5b171f0ef0ae.webp", "8592c47c-870c-42d5-91dc-4283eb9d79f1"],
  A0813: ["45bf99b0-3719-41a9-80f7-e223ead929b5.webp", "4f318677-5132-412f-9741-cd00adc615de"],
  A0888: ["77ab0f07-1c7d-4723-bf2b-5d4624f9c64f.webp", "c7a86d60-c595-4251-9dcd-f19db63b1508"],
  A0895: ["1117a298-c9b4-4321-baeb-71e81c2faba1.webp", "528374d7-4b38-448a-b45d-4d45d6f0f034"],
  A0901: ["2b199a34-691f-40d1-922d-77fc4c72f8ff.webp", "0299cc7d-de10-43cd-88a5-9617b483bc03"],
  A0820: ["85fdd561-183d-4e61-b704-ff6d81e341bc.webp", "c61d1686-1427-4a07-9879-f2f089ff2c1f"],
  A0906: ["d26dfc79-a810-4f29-ac0e-c2e679cbe407.webp", "fe71a2c8-a61c-4860-af6c-44346783f33d"],
  A0892: ["3b8827d1-317c-4419-ab01-efa07ed72283.webp", "950edb6e-ab55-4d66-9e95-05a4ec69e5dd"],
};

function isVerifiedLegacy(product: Product, principal: string, photo: Panorama): boolean {
  if (photo.sourceImageUrl) return false;
  const reviewed = verifiedLegacy[product.code.trim().toUpperCase()];
  if (!reviewed) return false;
  const [original, revision] = reviewed;
  return Boolean(sourceKey(principal)?.endsWith(`/product-images/${product.id}/${original}`)) &&
    Boolean(sourceKey(photo.desktop)?.endsWith(`/collection-panoramas/${product.id}/${revision}/desktop.webp`)) &&
    Boolean(sourceKey(photo.mobile)?.endsWith(`/collection-panoramas/${product.id}/${revision}/mobile.webp`));
}

// Products arrive in the same newest-first order as the catalog covers.
// One exact primary photo per canonical subcategory, not one per product code.
export function selectSubcategoryRepresentatives<T extends Product>(
  products: readonly T[],
  getSubcategory: (product: T) => string | undefined,
): T[] {
  const bySubcategory = new Map<string, T>();
  for (const product of products) {
    const slug = getSubcategory(product);
    if (!slug || slug === "sin-clasificar" || slug === "otros") continue;
    if (!product.product_images?.some(photo => photo.image_url)) continue;
    if (!bySubcategory.has(slug)) bySubcategory.set(slug, product);
  }
  return [...bySubcategory.values()];
}

export function hasPrincipalPanorama(product: Product, photo: Panorama): boolean {
  const principal = product.product_images?.find(image => image.image_url)?.image_url;
  return Boolean(principal && (sourceKey(photo.sourceImageUrl) === sourceKey(principal) ||
    isVerifiedLegacy(product, principal, photo)));
}

// The published code count is independent of the number of approved panoramas.
export function selectCollectionSlides<T extends Product>(products: T[], panoramas: Panorama[], getSubcategory?: (product: T) => string | undefined): Slide[] {
  const byCode = new Map<string, T>();
  for (const product of products) {
    const code = product.code?.trim().toUpperCase() || product.id;
    if (!byCode.has(code)) byCode.set(code, product);
  }
  const singleCode = byCode.size === 1;
  const slides: Slide[] = [];
  const selected = !singleCode && getSubcategory
    ? selectSubcategoryRepresentatives([...byCode.values()], getSubcategory)
    : [...byCode.values()];
  for (const product of selected) {
    const approved = panoramas.filter(photo => photo.productId === product.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    // Keep the administrator's panorama visibility/approval control.
    if (!approved.length) continue;
    const asSlide = (photo: Panorama): Slide => ({ id: photo.id, desktop: photo.desktop, mobile: photo.mobile });
    const urls = [...new Set((product.product_images ?? [])
      .map(photo => photo.image_url).filter((url): url is string => Boolean(url)))];
    if (singleCode) {
      // Restore existing approved gallery variants, including manually composed
      // panoramas whose source URL is unavailable. Keep the main photo first.
      const principal = urls[0] ? approved.find(photo => sourceKey(photo.sourceImageUrl) === sourceKey(urls[0])) : undefined;
      const ordered = principal ? [principal, ...approved.filter(photo => photo.id !== principal.id)] : approved;
      const seen = new Set<string>();
      for (const photo of ordered) {
        const key = sourceKey(photo.sourceImageUrl) ?? photo.desktop;
        if (seen.has(key)) continue;
        seen.add(key);
        slides.push(asSlide(photo));
      }
      continue;
    }
    for (const url of urls.slice(0, 1)) {
      const match = approved.find(photo => sourceKey(photo.sourceImageUrl) === sourceKey(url))
        ?? approved.find(photo => isVerifiedLegacy(product, url, photo));
      if (match) {
        slides.push(asSlide(match));
      }
      // No approved panorama for this source: omit it until regenerated.
      // Never render an uncomposed product photo in the storefront banner.
    }
  }
  // Never fall back to an unknown source in a multi-code category.
  return slides;
}
