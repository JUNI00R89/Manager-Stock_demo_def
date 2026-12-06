import type { Product } from './types';

/**
 * El producto de una lectura. El código se compara tal cual, como texto: «0770…» y «770…» son distintos.
 * Después el SKU (sin importar mayúsculas) y los códigos adicionales.
 */
/** Lo que hace falta para reconocer un producto por su código. */
export type Scannable = Pick<Product, 'name'> & Partial<Pick<Product, 'barcode' | 'sku' | 'codigosBarras'>>;

export function findProductByCode<P extends Scannable>(products: P[], code: string): P | null {
  const value = code.trim();
  if (!value) return null;
  const sku = value.toLowerCase();
  // Un EAN-13 que empieza por 0 tiene las mismas barras que un UPC-A de 12 dígitos: cada lector lo envía a su manera.
  const upcTwin = /^\d{12}$/.test(value) ? `0${value}` : /^0\d{12}$/.test(value) ? value.slice(1) : null;
  return (
    products.find(p => p.barcode === value) ??
    (upcTwin ? products.find(p => p.barcode === upcTwin) : undefined) ??
    products.find(p => p.sku?.toLowerCase() === sku) ??
    products.find(p => p.codigosBarras?.includes(value)) ??
    null
  );
}

/** Un código (al menos un número, sin espacios) y no una búsqueda por nombre como «arroz diana». */
export const looksLikeCode = (text: string) => /^[\w.-]{3,}$/.test(text.trim()) && /\d/.test(text);
