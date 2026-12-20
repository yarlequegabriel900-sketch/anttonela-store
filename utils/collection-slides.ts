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
  original?: boolean;
};

// The published code count is independent of the number of approved panoramas.
export function selectCollectionSlides(products: Product[], panoramas: Panorama[]): Slide[] {
  const byCode = new Map<string, Product>();
  for (const product of products) {
    const code = product.code?.trim().toUpperCase() || product.id;
    if (!byCode.has(code)) byCode.set(code, product);
  }
  const singleCode = byCode.size === 1;
  const slides: Slide[] = [];
  for (const product of byCode.values()) {
    const approved = panoramas.filter(photo => photo.productId === product.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    // Keep the administrator's panorama visibility/approval control.
    if (!approved.length) continue;
    const urls = [...new Set((product.product_images ?? [])
      .map(photo => photo.image_url).filter((url): url is string => Boolean(url)))];
    for (const [index, url] of (singleCode ? urls : urls.slice(0, 1)).entries()) {
      const match = approved.find(photo => photo.sourceImageUrl === url);
      if (match) {
        slides.push({ id: match.id, desktop: match.desktop, mobile: match.mobile });
      } else {
        // Never substitute an unrelated gallery panorama for the principal photo.
        slides.push({ id: product.id + ":original:" + index, desktop: url, mobile: url, original: true });
      }
    }
  }
  return slides;
}
