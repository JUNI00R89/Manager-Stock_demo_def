import { describe, expect, it } from 'vitest';
import { findProductByCode, looksLikeCode } from './scanCode';
import type { Product } from './types';

const product = (id: string, extra: Partial<Product>) => ({ id, name: id, sku: id, ...extra }) as Product;
const products = [
  product('arroz', { sku: 'ARZ-1', barcode: '0770123456789' }),
  product('cafe', { sku: 'CAF-2', barcode: '770123456789' }),
  product('pan', { sku: 'PAN-3', codigosBarras: ['111222'] } as Partial<Product>),
];

describe('buscar el producto de una lectura', () => {
  it('respeta los ceros iniciales: 0770… y 770… son productos distintos', () => {
    expect(findProductByCode(products, '0770123456789')?.id).toBe('arroz');
    expect(findProductByCode(products, '770123456789')?.id).toBe('cafe');
  });

  it('acepta el SKU sin importar mayúsculas y los códigos adicionales', () => {
    expect(findProductByCode(products, 'arz-1')?.id).toBe('arroz');
    expect(findProductByCode(products, ' 111222 ')?.id).toBe('pan');
  });

  it('un lector que lee el EAN-13 «0…» como UPC-A de 12 dígitos encuentra el mismo producto', () => {
    expect(findProductByCode(products, '770123456789')?.id).toBe('cafe'); // existe tal cual: gana
    const soloEan = [product('leche', { sku: 'LEC', barcode: '0770987654321' })];
    expect(findProductByCode(soloEan, '770987654321')?.id).toBe('leche');
    const soloUpc = [product('jugo', { sku: 'JUG', barcode: '770987654321' })];
    expect(findProductByCode(soloUpc, '0770987654321')?.id).toBe('jugo');
  });

  it('un código desconocido no devuelve nada', () => {
    expect(findProductByCode(products, '999')).toBeNull();
    expect(findProductByCode(products, '')).toBeNull();
  });

  it('distingue un código de una búsqueda por nombre', () => {
    expect(looksLikeCode('7701234567890')).toBe(true);
    expect(looksLikeCode('ABC-123')).toBe(true);
    expect(looksLikeCode('arroz diana')).toBe(false);
    expect(looksLikeCode('ab')).toBe(false);
  });
});
