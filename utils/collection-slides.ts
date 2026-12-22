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

// The published code count is independent of the number of approved panoramas.
export function selectCollectionSlides(products: Product[], panoramas: Panorama[]): Slide[] {
  const byCode = new Map<string, Product>();
  for (const product of products) {
    const code = product.code?.trim().toUpperCase() || product.id;
    if (!byCode.has(code)) byCode.set(code, product);
  }
  const singleCode = byCode.size === 1;
  const slides: Slide[] = [];
  const existingBeige: Slide[] = [];
  for (const product of byCode.values()) {
    const approved = panoramas.filter(photo => photo.productId === product.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    // Keep the administrator's panorama visibility/approval control.
    if (!approved.length) continue;
    const asSlide = (photo: Panorama): Slide => ({ id: photo.id, desktop: photo.desktop, mobile: photo.mobile });
    existingBeige.push(...(singleCode ? approved : approved.slice(0, 1)).map(asSlide));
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
      const match = approved.find(photo => sourceKey(photo.sourceImageUrl) === sourceKey(url));
      if (match) {
        slides.push(asSlide(match));
      }
      // No approved panorama for this source: omit it until regenerated.
      // Never render an uncomposed product photo in the storefront banner.
    }
  }
  // Legacy panoramas may use a different or missing source URL. Preserve the
  // reviewed beige design if a strict filter would leave the whole category empty.
  // Multi-code recovery still has at most one approved panorama per product code.
  return slides.length ? slides : existingBeige;
}
