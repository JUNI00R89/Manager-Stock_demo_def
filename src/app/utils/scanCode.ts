import type { Product } from './types';

/**
 * El producto de una lectura. El código se compara tal cual, como texto: «0770…» y «770…» son distintos.
 * Después el SKU (sin importar mayúsculas) y los códigos adicionales.
 */
export function findProductByCode(products: Product[], code: string): Product | null {
  const value = code.trim();
  if (!value) return null;
  const sku = value.toLowerCase();
  return (
    products.find(p => p.barcode === value) ??
    products.find(p => p.sku?.toLowerCase() === sku) ??
    products.find(p => p.codigosBarras?.includes(value)) ??
    null
  );
}

/** Un código (al menos un número, sin espacios) y no una búsqueda por nombre como «arroz diana». */
export const looksLikeCode = (text: string) => /^[\w.-]{3,}$/.test(text.trim()) && /\d/.test(text);
