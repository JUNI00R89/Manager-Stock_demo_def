import { useEffect } from 'react';
import { getRestaurantPrefs, saveRestaurantPrefs } from '../services/dataService';
import { toastError } from './notifications';

/** Cada cuánto se vuelven a leer del servidor el personal y los ajustes del restaurante. */
export const RESTAURANT_SYNC_MS = 30_000;

const inFlight = new Map<string, Promise<void>>();

/**
 * Corre `task` una sola vez a la vez por clave: varias pantallas montadas al mismo tiempo
 * (mesero, selector de personal) comparten la misma consulta en lugar de repetirla.
 */
export function runOnce(key: string, task: () => Promise<void>): Promise<void> {
  const running = inFlight.get(key);
  if (running) return running;
  const promise = task()
    .catch(() => {
      // Sin red o sin permiso: se queda la copia guardada en el equipo y se reintenta luego.
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, promise);
  return promise;
}

/** Llama a `sync` al montar y cada RESTAURANT_SYNC_MS mientras la pantalla esté abierta. */
export function usePeriodicSync(key: string, sync: () => Promise<void>) {
  useEffect(() => {
    void sync();
    const timer = window.setInterval(() => void sync(), RESTAURANT_SYNC_MS);
    return () => window.clearInterval(timer);
    // `sync` cambia en cada render; la clave ya identifica qué se sincroniza.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

export type RestaurantPrefsKey = 'settings' | 'catalog';
const prefsAppliers = new Map<RestaurantPrefsKey, (scope: string, value: unknown) => void>();

/** Cada almacén (ajustes, menú) dice cómo guardar en el equipo lo que llega del servidor. */
export function registerPrefsApplier(key: RestaurantPrefsKey, apply: (scope: string, value: unknown) => void) {
  prefsAppliers.set(key, apply);
}

export function syncRestaurantPrefs(scope: string): Promise<void> {
  return runOnce(`prefs:${scope}`, async () => {
    const prefs = await getRestaurantPrefs();
    (['settings', 'catalog'] as const).forEach(key => {
      if (prefs?.[key] != null) prefsAppliers.get(key)?.(scope, prefs[key]);
    });
  });
}

export function pushRestaurantPrefs(key: RestaurantPrefsKey, value: unknown) {
  void saveRestaurantPrefs(key, value).catch(error =>
    toastError(error, 'No se pudo guardar el cambio en el servidor; los demás equipos no lo verán.'),
  );
}

export function resetRestaurantSyncForTests() {
  inFlight.clear();
}
