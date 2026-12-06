import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, NoConnectionError } from './dataService';
import { clearSavedReads } from './savedReads';

// CacheStorage mínimo en memoria (jsdom no lo trae).
const store = new Map<string, string>();
const fakeCaches = {
  open: async () => ({ put: async (url: string, response: Response) => void store.set(url, await response.text()) }),
  match: async (url: string) => (store.has(url) ? new Response(store.get(url)) : undefined),
  delete: async () => (store.clear(), true),
};
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

describe('ver la app sin internet', () => {
  beforeEach(() => {
    vi.stubGlobal('caches', fakeCaches);
    localStorage.setItem('manager_stock_auth_user', JSON.stringify({ id: 'U1' }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    store.clear();
    localStorage.clear();
  });

  it('una lectura sin red responde con la última copia guardada', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify([{ id: 'P1' }]), { status: 200 })));
    expect(await api('/products')).toEqual([{ id: 'P1' }]);
    await flush();

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    expect(await api('/products')).toEqual([{ id: 'P1' }]);
  });

  it('sin copia, o al intentar cambiar algo, avisa que no hay conexión', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(api('/customers')).rejects.toThrow('todavía no hay datos guardados');
    const write = api('/customers', { method: 'POST', body: '{}' });
    await expect(write).rejects.toBeInstanceOf(NoConnectionError);
    await expect(write).rejects.toThrow('esta acción necesita internet');
  });

  it('la revisión de conexión nunca usa copia, y cerrar sesión las borra', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"status":"ok"}', { status: 200 })));
    await api('/health');
    await api('/sales');
    await flush();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(api('/health')).rejects.toBeInstanceOf(NoConnectionError);

    await clearSavedReads();
    await expect(api('/sales')).rejects.toBeInstanceOf(NoConnectionError);
  });

  it('cada usuario ve solo sus copias', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('[1]', { status: 200 })));
    await api('/sales');
    await flush();
    localStorage.setItem('manager_stock_auth_user', JSON.stringify({ id: 'U2' }));
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(api('/sales')).rejects.toBeInstanceOf(NoConnectionError);
  });
});
