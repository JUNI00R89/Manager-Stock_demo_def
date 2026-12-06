// Barras de las etiquetas de producto (EAN-13 y Code 128). La librería instalada (@zxing/library)
// solo dibuja QR; las pruebas leen cada etiqueta con su lector para comprobar que dice el mismo código.

export type LabelFormat = 'EAN-13' | 'Code 128';
export interface LabelCode {
  value: string;
  format: LabelFormat;
}

/** El código guardado tal cual (ceros iniciales incluidos); sin código, el SKU. */
export function labelCode(product: { barcode?: string; sku: string }): LabelCode {
  const value = product.barcode?.trim() || product.sku.trim();
  return { value, format: isEan13(value) ? 'EAN-13' : 'Code 128' };
}

export function isEan13(value: string) {
  if (!/^\d{13}$/.test(value)) return false;
  const digits = [...value].map(Number);
  const sum = digits.slice(0, 12).reduce((total, digit, i) => total + digit * (i % 2 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === digits[12];
}

const EAN_L = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
];
const EAN_R = EAN_L.map(code => [...code].map(bit => (bit === '1' ? '0' : '1')).join(''));
const EAN_G = EAN_R.map(code => [...code].reverse().join(''));
const EAN_PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

function ean13(value: string) {
  const digits = [...value].map(Number);
  const parity = EAN_PARITY[digits[0]];
  const left = digits
    .slice(1, 7)
    .map((d, i) => (parity[i] === 'L' ? EAN_L : EAN_G)[d])
    .join('');
  const right = digits
    .slice(7)
    .map(d => EAN_R[d])
    .join('');
  return `101${left}01010${right}101`;
}

/** Anchos de barra y espacio de los 107 símbolos de Code 128 (106 es la parada, de 7 anchos). */
export const CODE128_PATTERNS = (
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 ' +
  '123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 ' +
  '232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 ' +
  '313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 ' +
  '111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
  '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 ' +
  '114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'
).split(' ');
const START_B = 104;
const START_C = 105;
const STOP = 106;

function code128(value: string) {
  if (!/^[\x20-\x7e]{1,80}$/.test(value))
    throw new Error('Este código no se puede imprimir: usa letras sin tilde, números y signos simples (máx. 80).');
  // Solo números en cantidad par: juego C (dos dígitos por símbolo, conserva los ceros). Lo demás, juego B.
  const symbols =
    /^\d+$/.test(value) && value.length % 2 === 0
      ? [START_C, ...(value.match(/\d\d/g) ?? []).map(Number)]
      : [START_B, ...[...value].map(char => char.charCodeAt(0) - 32)];
  const check = symbols.reduce((sum, symbol, i) => sum + symbol * (i || 1), 0) % 103;
  return [...symbols, check, STOP]
    .map(symbol => [...CODE128_PATTERNS[symbol]].map((width, i) => (i % 2 ? '0' : '1').repeat(Number(width))).join(''))
    .join('');
}

/** Las barras como texto de unos (barra) y ceros (espacio), un carácter por módulo. */
export function modulesFor(code: LabelCode): string {
  return code.format === 'EAN-13' ? ean13(code.value) : code128(code.value);
}
