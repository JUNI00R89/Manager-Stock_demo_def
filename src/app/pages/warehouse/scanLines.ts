import type { ScanOutcome } from '../../components/ScanField';
import type { Product } from '../../utils/types';
import { fmtQty } from './shared';

/**
 * Una lectura del lector en un formulario de líneas: si el producto ya está, suma uno en esa línea;
 * si no, ocupa la línea vacía o agrega una. `fresh` arma la línea del producto (unidad, costo, ubicación).
 * `field` es la columna de la cantidad (en ajustes, `quantityDelta`).
 */
export function scanIntoLines<
  F extends string = 'quantity',
  L extends { key: string; productId: string } & Record<F, string> = { key: string; productId: string } & Record<
    F,
    string
  >,
>(lines: L[], product: Product, fresh: () => L, field: F = 'quantity' as F): { lines: L[]; quantity: number } {
  const same = lines.find(line => line.productId === product.id);
  if (same) {
    const quantity = (Number(same[field]) || 0) + 1;
    return { lines: lines.map(line => (line === same ? { ...line, [field]: String(quantity) } : line)), quantity };
  }
  const empty = lines.find(line => !line.productId);
  const added = { ...fresh(), [field]: '1' };
  return {
    lines: empty ? lines.map(line => (line === empty ? { ...added, key: empty.key } : line)) : [...lines, added],
    quantity: 1,
  };
}

/** Lo que se le dice a quien saca mercancía: sin existencias, o que lleva más de lo que hay. */
export function outgoingOutcome(product: Product, quantity: number): ScanOutcome {
  if (quantity > product.stock)
    return {
      kind: 'warning',
      message: `${product.name}: llevas ${fmtQty(quantity)} y solo hay ${fmtQty(product.stock)} disponibles.`,
    };
  return { kind: 'added', quantity };
}
