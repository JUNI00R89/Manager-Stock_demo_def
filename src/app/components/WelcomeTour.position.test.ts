import { describe, expect, it } from 'vitest';
import { cardPosition } from './WelcomeTour';

const rect = (top: number, left: number, width: number, height: number) =>
  ({ top, left, width, height, bottom: top + height, right: left + width }) as DOMRect;
const SCREEN = { width: 820, height: 610 };

describe('posición del globo del tutorial', () => {
  it('un elemento alto como el menú lateral: el globo va al lado y no se sale por arriba', () => {
    const pos = cardPosition(rect(62, 0, 196, 488), SCREEN);
    expect(pos.left).toBeGreaterThanOrEqual(196);
    expect(pos.top).toBeGreaterThanOrEqual(0);
    expect(pos.bottom).toBeUndefined();
  });

  it('un botón arriba: el globo va debajo', () => {
    expect(cardPosition(rect(10, 700, 40, 32), SCREEN)).toMatchObject({ top: 54 });
  });

  it('un enlace abajo: el globo va encima', () => {
    expect(cardPosition(rect(500, 20, 160, 30), SCREEN)).toMatchObject({ bottom: 122 });
  });

  it('en celular, sin espacio al lado, el globo queda dentro de la pantalla', () => {
    const pos = cardPosition(rect(40, 0, 360, 560), { width: 375, height: 610 });
    expect(pos.top).toBeGreaterThanOrEqual(0);
    expect(pos.bottom).toBeUndefined();
  });
});
