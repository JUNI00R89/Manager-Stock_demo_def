import { labelCode, modulesFor, type LabelCode } from './barcodeLabel';
import { formatMoney } from './restaurantFormat';

export interface LabelProduct {
  name: string;
  sku: string;
  barcode?: string;
  price: number;
}
export interface LabelOptions {
  showPrice: boolean;
  /** Impresora de etiquetas (rollo): una etiqueta por página de 60 × 32 mm. */
  onePerPage: boolean;
}

const QUIET = 10; // margen blanco a cada lado: sin él los lectores no encuentran el inicio

/** Las barras como SVG: un rectángulo por cada tramo de módulos negros. */
export function barcodeSvg(code: LabelCode): string {
  const modules = modulesFor(code);
  const width = modules.length + QUIET * 2;
  const bars = [...modules.matchAll(/1+/g)]
    .map(run => `<rect x="${run.index! + QUIET}" y="0" width="${run[0].length}" height="50"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 50" preserveAspectRatio="none" shape-rendering="crispEdges"><rect width="${width}" height="50" fill="#fff"/><g fill="#000">${bars}</g></svg>`;
}

export const svgDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

const escape = (text: string) =>
  text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

/** El documento que se imprime: cada producto repetido según sus copias. */
export function labelsHtml(items: { product: LabelProduct; copies: number }[], options: LabelOptions): string {
  const labels = items.flatMap(({ product, copies }) => {
    const code = labelCode(product);
    const label = `<div class="label"><div class="name">${escape(product.name)}</div><img alt="" src="${svgDataUrl(
      barcodeSvg(code),
    )}"/><div class="code">${escape(code.value)}</div>${
      options.showPrice ? `<div class="price">${escape(formatMoney(product.price))}</div>` : ''
    }</div>`;
    return Array.from({ length: copies }, () => label);
  });
  const page = options.onePerPage
    ? '@page { size: 60mm 32mm; margin: 0 } .sheet { display: block } .label { border: 0; page-break-after: always }'
    : '@page { margin: 8mm } .sheet { display: flex; flex-wrap: wrap; gap: 2mm } .label { border: 0.2mm dashed #cbd5e1 }';
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Etiquetas</title><style>
* { box-sizing: border-box; margin: 0 }
body { font-family: Arial, sans-serif; color: #000 }
.label { width: 60mm; height: 32mm; padding: 2mm 3mm; display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; break-inside: avoid }
.name { font-size: 9pt; font-weight: bold; width: 100%; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
img { width: 100%; height: 14mm; margin: 1mm 0 }
.code { font-size: 9pt; letter-spacing: 0.5pt }
.price { font-size: 10pt; font-weight: bold }
${page}
</style></head><body><div class="sheet">${labels.join('')}</div></body></html>`;
}

/** Abre el diálogo de impresión del navegador (desde ahí también se guarda como PDF). */
export function printLabels(html: string) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(html);
  doc.close();
  const images = [...doc.images].map(img => (img.complete ? Promise.resolve() : new Promise(r => (img.onload = r))));
  void Promise.all(images).then(() => {
    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    window.setTimeout(() => frame.remove(), 1000);
  });
}
