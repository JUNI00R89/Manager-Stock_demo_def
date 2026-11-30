// Mismas reglas que backend/core/security.py (password_problem): el servidor es quien decide,
// esto solo avisa mientras se escribe.

const COMMON_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  '87654321',
  '11111111',
  '00000000',
  '12341234',
  'password',
  'password1',
  'password12',
  'password123',
  'passw0rd',
  'qwerty123',
  'qwertyuiop',
  'abc12345',
  'abcd1234',
  'a1234567',
  '1q2w3e4r',
  '1qaz2wsx',
  'iloveyou1',
  'admin123',
  'admin1234',
  'contraseña',
  'contrasena',
  'contrasena1',
  'contraseña1',
  'colombia1',
  'colombia123',
  'managerstock',
  'managerstock1',
  'manager123',
  'bienvenido1',
  'hola1234',
  'tequiero1',
]);

export interface PasswordCheck {
  label: string;
  ok: boolean;
}

/** Lista de requisitos para mostrar con ✓ / ✗ debajo del campo. */
export function passwordChecks(password: string): PasswordCheck[] {
  return [
    { label: 'Al menos 8 caracteres', ok: password.length >= 8 },
    { label: 'Letras y números', ok: /\p{L}/u.test(password) && /\d/.test(password) },
    {
      label: 'No es una contraseña común ni repetitiva',
      ok: password.length > 0 && new Set(password).size >= 4 && !COMMON_PASSWORDS.has(password.toLowerCase()),
    },
  ];
}

/** Motivo por el que no sirve, o null si cumple. */
export function passwordProblem(password: string): string | null {
  if (password.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) return 'La contraseña debe combinar letras y números.';
  if (new Set(password).size < 4) return 'La contraseña repite demasiado los mismos caracteres.';
  if (COMMON_PASSWORDS.has(password.toLowerCase())) return 'Esa contraseña es demasiado común. Elige otra.';
  return null;
}

/** 0 (vacía) a 4 (muy segura), solo para el indicador visual. */
export function passwordStrength(password: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  if (!password) return { score: 0, label: '' };
  if (passwordProblem(password)) return { score: 1, label: 'Débil' };
  let points = 0;
  if (password.length >= 12) points++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points++;
  if (/[^\p{L}\d]/u.test(password)) points++;
  if (points >= 2) return { score: 4, label: 'Muy segura' };
  if (points === 1) return { score: 3, label: 'Segura' };
  return { score: 2, label: 'Aceptable' };
}

/** Validación simple de correo para avisar mientras se escribe (el servidor valida de nuevo). */
export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}
