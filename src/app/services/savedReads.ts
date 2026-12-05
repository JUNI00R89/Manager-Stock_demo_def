/**
 * Copia de las últimas lecturas del servidor (GET) para ver la app sin internet.
 *
 * Cada respuesta correcta se guarda en el almacenamiento de caché del navegador,
 * separada por usuario. Si después falla la red, se responde con la copia: las
 * pantallas muestran los últimos datos conocidos en vez de quedar vacías. Se borra
 * al cerrar sesión para que otra persona del mismo equipo no vea esos datos.
 */
const CACHE_NAME = 'manager-stock-datos';
const USER_KEY = 'manager_stock_auth_user';

function cacheUrl(path: string): string | null {
  // /health dice si hay conexión: nunca debe responder con una copia.
  if (typeof caches === 'undefined' || path.startsWith('/auth/') || path.startsWith('/health')) return null;
  try {
    const user = JSON.parse(localStorage.getItem(USER_KEY) || 'null') as { id?: string } | null;
    return user?.id ? `https://datos.manager-stock.local/${encodeURIComponent(user.id)}${path}` : null;
  } catch {
    return null;
  }
}

export function saveRead(path: string, rawBody: string): void {
  const url = cacheUrl(path);
  if (!url) return;
  void caches
    .open(CACHE_NAME)
    .then(cache => cache.put(url, new Response(rawBody, { headers: { 'Content-Type': 'application/json' } })))
    .catch(() => undefined); // sin espacio o sin permiso: simplemente no queda copia
}

/** Texto de la última respuesta guardada para esta ruta, o null si no hay. */
export async function savedRead(path: string): Promise<string | null> {
  const url = cacheUrl(path);
  if (!url) return null;
  try {
    const response = await caches.match(url, { cacheName: CACHE_NAME });
    return response ? await response.text() : null;
  } catch {
    return null;
  }
}

export async function clearSavedReads(): Promise<void> {
  if (typeof caches === 'undefined') return;
  await caches.delete(CACHE_NAME).catch(() => false);
}
