import type { Product } from '../types';

const isLegacyPlaceholderImage = (image: unknown): boolean =>
  typeof image === 'string' &&
  /^https?:\/\/(?:www\.)?picsum\.photos(?:\/|$)/i.test(image);

const isValidProductImage = (image: unknown): image is string =>
  typeof image === 'string' &&
  image.trim().length > 0 &&
  !isLegacyPlaceholderImage(image);

export const isRawMaterialCategory = (category?: string) => {
  const normalizedCategory = (category || '').trim().toLocaleLowerCase();
  return normalizedCategory.includes('raw material')
    || normalizedCategory.includes('خامات')
    || normalizedCategory.includes('مواد خام')
    || normalizedCategory.includes('المواد الخام');
};

// Preserve both embedded images and external image URLs.
export const getUserUploadedProductImages = (
  product: Pick<Product, 'image' | 'images'>
): string[] => {
  const candidates = [product.image, ...(product.images || [])];
  return Array.from(new Set(candidates.filter(isValidProductImage)));
};

export const getProductImageForDisplay = (product: Product): string | undefined => {
  const candidates = isRawMaterialCategory(product.category)
    ? [product.image, ...(product.images || [])]
    : [product.image];

  return candidates.find(isValidProductImage);
};
