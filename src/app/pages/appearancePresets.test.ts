import { describe, expect, it } from 'vitest';
import { APPEARANCE_PRESETS } from './appearancePresets';

describe('paletas de personalización', () => {
  it('cada paleta tiene colores propios: elegir una cambia de verdad la apariencia', () => {
    const primaries = APPEARANCE_PRESETS.map(preset => preset.theme.primary.toUpperCase());
    expect(new Set(primaries).size).toBe(APPEARANCE_PRESETS.length);
    expect(APPEARANCE_PRESETS.map(preset => preset.label)).toEqual([
      'Naranja',
      'Azul petróleo',
      'Terracota',
      'Grafito',
      'Verde servicios',
      'Salvia hotel',
    ]);
  });

  it('todas son colores hexadecimales válidos para el selector de color', () => {
    for (const { theme } of APPEARANCE_PRESETS)
      for (const value of [theme.primary, theme.secondary, theme.accent]) expect(value).toMatch(/^#[0-9A-F]{6}$/i);
  });
});
