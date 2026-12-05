import { afterEach, describe, expect, it, vi } from 'vitest';

const unsubscribe = vi.fn();
const firebaseRepo = {
  listar: vi.fn(async () => []),
  suscribirse: vi.fn(() => unsubscribe),
};
vi.mock('./firebasePedidosRepository', () => ({ getFirebasePedidosRepository: () => firebaseRepo }));

describe('getPedidosRepository con Firebase', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('carga Firebase al usarlo y delega las llamadas', async () => {
    vi.stubEnv('VITE_RESTAURANT_BACKEND', 'firebase');
    const { getPedidosRepository } = await import('./restaurantPedidosRepository');
    await getPedidosRepository().listar('neg-1');
    expect(firebaseRepo.listar).toHaveBeenCalledWith('neg-1');
  });

  it('suscribirse cancelado antes de cargar no deja la suscripción viva', async () => {
    vi.stubEnv('VITE_RESTAURANT_BACKEND', 'firebase');
    const { getPedidosRepository } = await import('./restaurantPedidosRepository');
    const stop = getPedidosRepository().suscribirse('neg-1', () => {});
    stop();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(firebaseRepo.suscribirse).not.toHaveBeenCalled();
  });

  it('suscribirse activo se puede cancelar después de cargar', async () => {
    vi.stubEnv('VITE_RESTAURANT_BACKEND', 'firebase');
    const { getPedidosRepository } = await import('./restaurantPedidosRepository');
    const stop = getPedidosRepository().suscribirse('neg-1', () => {});
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(firebaseRepo.suscribirse).toHaveBeenCalledTimes(1);
    stop();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
