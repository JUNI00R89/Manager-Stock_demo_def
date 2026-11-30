// El servidor manda en cada respuesta el vencimiento de la sesión (cabecera X-Session-Expires).
// Se guarda aquí para que la app avise unos minutos antes de que se cierre por inactividad.

export const SESSION_EXPIRY_EVENT = 'manager-stock:session-expiry';
let current: number | null = null;

export function noteSessionExpiry(iso: string | null) {
  const at = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(at) || at === current) return;
  current = at;
  window.dispatchEvent(new CustomEvent(SESSION_EXPIRY_EVENT, { detail: at }));
}

export function sessionExpiry(): number | null {
  return current;
}

export function clearSessionExpiry() {
  current = null;
}
