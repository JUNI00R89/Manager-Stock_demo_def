import { describe, expect, it } from 'vitest';
import { barcodeSvg, labelsHtml } from './printLabels';

const arroz = { name: 'Arroz <500 g>', sku: 'ARZ-1', barcode: '0770123456786', price: 3500 };

describe('hoja de etiquetas', () => {
  it('repite cada producto según sus copias y conserva los ceros del código', () => {
    const html = labelsHtml([{ product: arroz, copies: 3 }], { showPrice: false, onePerPage: false });
    expect(html.match(/class="label"/g)).toHaveLength(3);
    expect(html).toContain('>0770123456786<');
    expect(html).not.toContain('3.500');
  });

  it('escapa el nombre y puede mostrar el precio', () => {
    const html = labelsHtml([{ product: arroz, copies: 1 }], { showPrice: true, onePerPage: false });
    expect(html).toContain('Arroz &lt;500 g&gt;');
    expect(html).toMatch(/\$\s?3\.500/);
  });

  it('en impresora de etiquetas cada una va en su propia página', () => {
    const html = labelsHtml([{ product: arroz, copies: 2 }], { showPrice: false, onePerPage: true });
    expect(html).toContain('@page { size: 60mm 32mm');
  });

  it('las barras son un SVG con una barra por cada tramo negro', () => {
    const svg = barcodeSvg({ value: '0770123456786', format: 'EAN-13' });
    expect(svg.startsWith('<svg')).toBe(true);
    expect((svg.match(/<rect/g) ?? []).length).toBeGreaterThan(20);
  });
});
