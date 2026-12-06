import {
  BarcodeFormat,
  BinaryBitmap,
  Code128Reader,
  DecodeHintType,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource,
} from '@zxing/library';
import { describe, expect, it } from 'vitest';
import { CODE128_PATTERNS, labelCode, modulesFor } from './barcodeLabel';

/** Dibuja las barras como una imagen en gris y la lee con ZXing, como lo haría un lector. */
function decode(modules: string) {
  const quiet = 12;
  const scale = 3;
  const width = (modules.length + quiet * 2) * scale;
  const height = 40;
  const pixels = new Uint8ClampedArray(width * height).fill(255);
  for (let y = 0; y < height; y++)
    for (let m = 0; m < modules.length; m++)
      if (modules[m] === '1') for (let s = 0; s < scale; s++) pixels[y * width + (m + quiet) * scale + s] = 0;
  const reader = new MultiFormatReader();
  const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.CODE_128]]]);
  const result = reader.decode(
    new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(pixels, width, height))),
    hints,
  );
  return { text: result.getText(), format: BarcodeFormat[result.getBarcodeFormat()] };
}

describe('etiquetas con código de barras', () => {
  it('la tabla de Code 128 es la misma que usa el lector de ZXing', () => {
    const zxing = (Code128Reader as unknown as { CODE_PATTERNS: number[][] }).CODE_PATTERNS;
    expect(CODE128_PATTERNS.slice(0, 106).map(p => [...p].map(Number))).toEqual(
      zxing.slice(0, 106).map(p => Array.from(p).slice(0, 6)),
    );
  });

  it('un EAN-13 válido sale como EAN-13 y se lee igual, con su cero inicial', () => {
    const code = labelCode({ barcode: '0770123456786', sku: 'ARZ-1' });
    expect(code).toEqual({ value: '0770123456786', format: 'EAN-13' });
    expect(decode(modulesFor(code))).toEqual({ text: '0770123456786', format: 'EAN_13' });
  });

  it('un código con ceros iniciales que no es EAN-13 sale en Code 128 sin perder los ceros', () => {
    for (const value of ['000123', '00045', '0770123456789', 'CAF-2024']) {
      const code = labelCode({ barcode: value, sku: 'X' });
      expect(code.format).toBe('Code 128');
      expect(decode(modulesFor(code))).toEqual({ text: value, format: 'CODE_128' });
    }
  });

  it('sin código guardado usa el SKU, que la caja también reconoce', () => {
    const code = labelCode({ barcode: '  ', sku: 'PAN-3' });
    expect(code).toEqual({ value: 'PAN-3', format: 'Code 128' });
    expect(decode(modulesFor(code)).text).toBe('PAN-3');
  });

  it('caracteres que Code 128 no admite se rechazan con un mensaje claro', () => {
    expect(() => modulesFor({ value: 'café', format: 'Code 128' })).toThrow(/no se puede/i);
  });
});
