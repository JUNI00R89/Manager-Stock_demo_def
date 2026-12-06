import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ScanField, type ScanOutcome } from './ScanField';
import type { Product } from '../utils/types';

const products = [
  { id: 'a', name: 'Caja grande', sku: 'CJ-1', barcode: '0770123456786', stock: 2 },
  { id: 'b', name: 'Cinta', sku: 'CT-1', barcode: '111', stock: 0 },
] as Product[];

/** Una lista de líneas como las de Entradas o Conteos: leer suma uno a la misma línea. */
function Harness({ limitStock = false }: { limitStock?: boolean }) {
  const [lines, setLines] = useState<Record<string, number>>({});
  const onScan = (product: Product): ScanOutcome => {
    const next = (lines[product.id] ?? 0) + 1;
    if (limitStock && next > product.stock) return { kind: 'noStock', stock: product.stock };
    setLines({ ...lines, [product.id]: next });
    return { kind: 'added', quantity: next };
  };
  return (
    <>
      <ScanField products={products} onScan={onScan} />
      <p data-testid="lines">{JSON.stringify(lines)}</p>
    </>
  );
}

const scan = (code: string) => {
  const input = screen.getByRole('textbox', { name: /Escanear código/ });
  fireEvent.change(input, { target: { value: code } });
  fireEvent.keyDown(input, { key: 'Enter' });
};

describe('campo de escaneo común', () => {
  it('cada lectura suma una unidad al mismo producto y lo confirma', () => {
    render(<Harness />);
    scan('0770123456786');
    scan('770123456786'); // el mismo EAN-13 leído como UPC-A
    expect(screen.getByTestId('lines')).toHaveTextContent('{"a":2}');
    expect(screen.getByRole('status')).toHaveTextContent('Añadido: Caja grande · 2 unidades');
    expect(screen.getByRole('status')).not.toHaveTextContent('carrito');
    expect(screen.getByRole('textbox', { name: /Escanear código/ })).toHaveValue('');
  });

  it('un código desconocido lo dice y no agrega nada', () => {
    render(<Harness />);
    scan('999');
    expect(screen.getByRole('status')).toHaveTextContent('El código 999 no está registrado');
    expect(screen.getByTestId('lines')).toHaveTextContent('{}');
  });

  it('sin existencias, lo dice', () => {
    render(<Harness limitStock />);
    scan('111');
    expect(screen.getByRole('status')).toHaveTextContent('Sin existencias: Cinta');
  });
});
