import { describe, expect, it } from 'vitest';
import { scanIntoLines } from './scanLines';
import type { Product } from '../../utils/types';

type Line = { key: string; productId: string; quantity: string };
const caja = { id: 'a', name: 'Caja' } as Product;
const cinta = { id: 'b', name: 'Cinta' } as Product;
const line = (product: Product) => (): Line => ({ key: 'nueva', productId: product.id, quantity: '1' });

describe('scanIntoLines', () => {
  it('usa la línea vacía del formulario para la primera lectura', () => {
    const result = scanIntoLines([{ key: 'k1', productId: '', quantity: '1' }], caja, line(caja));
    expect(result).toEqual({ lines: [{ key: 'k1', productId: 'a', quantity: '1' }], quantity: 1 });
  });

  it('suma uno en la misma línea al leer otra vez el mismo producto', () => {
    const result = scanIntoLines([{ key: 'k1', productId: 'a', quantity: '4' }], caja, line(caja));
    expect(result).toEqual({ lines: [{ key: 'k1', productId: 'a', quantity: '5' }], quantity: 5 });
  });

  it('agrega una línea nueva para otro producto', () => {
    const result = scanIntoLines([{ key: 'k1', productId: 'a', quantity: '2' }], cinta, line(cinta));
    expect(result.lines.map(l => [l.productId, l.quantity])).toEqual([
      ['a', '2'],
      ['b', '1'],
    ]);
    expect(result.quantity).toBe(1);
  });
});

describe('scanIntoLines en ajustes', () => {
  it('suma en la columna de variación', () => {
    const lines = [{ key: 'k1', productId: 'a', quantityDelta: '2' }];
    const result = scanIntoLines(lines, caja, () => ({ key: 'n', productId: 'a', quantityDelta: '' }), 'quantityDelta');
    expect(result.lines[0].quantityDelta).toBe('3');
  });
});
