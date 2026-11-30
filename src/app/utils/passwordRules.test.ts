import { describe, expect, it } from 'vitest';
import { looksLikeEmail, passwordChecks, passwordProblem, passwordStrength } from './passwordRules';

describe('passwordRules (mismas reglas que el servidor)', () => {
  it.each([
    ['corta1', '8 caracteres'],
    ['solamenteletras', 'letras y números'],
    ['12345678', 'letras y números'],
    ['Password123', 'común'],
    ['aaaa1111', 'repite'],
  ])('rechaza %s', (password, reason) => {
    expect(passwordProblem(password)).toContain(reason);
  });

  it('acepta una contraseña con letras, números y variedad', () => {
    expect(passwordProblem('PruebaSegura123!')).toBeNull();
    expect(passwordChecks('PruebaSegura123!').every(check => check.ok)).toBe(true);
  });

  it('el indicador sube con largo, mayúsculas y símbolos', () => {
    expect(passwordStrength('').score).toBe(0);
    expect(passwordStrength('12345678').label).toBe('Débil');
    expect(passwordStrength('caja2026x').label).toBe('Aceptable');
    expect(passwordStrength('PruebaSegura123!').label).toBe('Muy segura');
  });

  it('reconoce correos con forma válida', () => {
    expect(looksLikeEmail('dueno@tienda.co')).toBe(true);
    expect(looksLikeEmail('dueno@tienda')).toBe(false);
    expect(looksLikeEmail('sin arroba.com')).toBe(false);
  });
});
