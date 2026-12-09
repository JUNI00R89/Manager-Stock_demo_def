import { afterEach, describe, expect, it, vi } from 'vitest';

const getOrders = vi.fn(async (): Promise<unknown[]> => []);
vi.mock('../services/dataService', () => ({
  dataService: { getOrders, getTables: vi.fn(async () => []) },
  getBusinessConfig: vi.fn(async () => ({ taxRate: 0.19 })),
}));

vi.mock('../services/offlineQueue', () => ({ withOfflineOrders: <T>(rows: T) => rows }));

const { SharedPedidosRepository } = await import('./sharedPedidosRepository');
const legacy = { listar: vi.fn(async () => []), suscribirse: vi.fn(() => () => {}) };

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
}

afterEach(() => {
  vi.useRealTimers();
  setHidden(false);
  getOrders.mockClear();
});

describe('pedidos compartidos: consulta periódica', () => {
  it('no consulta al servidor con la pantalla oculta y se pone al día al volver', async () => {
    vi.useFakeTimers();
    const repo = new SharedPedidosRepository(legacy as never);
    const stop = repo.suscribirse('neg-1', () => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(getOrders).toHaveBeenCalledTimes(1);

    setHidden(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(getOrders).toHaveBeenCalledTimes(1);

    setHidden(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(getOrders).toHaveBeenCalledTimes(2);
    stop();
  });
});

describe('pedidos compartidos: nombre de la mesa', () => {
  it('muestra el nombre con que se tomó el pedido, no solo el número', async () => {
    const row = {
      id: 'PED-1',
      status: 'received',
      channel: 'table',
      tableNumber: 1,
      customer: 'Terraza 1',
      waiter: 'Ana',
      notes: '',
      total: 18000,
      items: [],
      created_at: '2026-12-08T20:00:00',
      restaurantMetadata: { numero: 2 },
    };
    getOrders.mockResolvedValueOnce([row, { ...row, id: 'PED-2', customer: '' }]);
    const [named, plain] = await new SharedPedidosRepository(legacy as never).listar('neg-1');
    expect(named.mesaNombre).toBe('Terraza 1');
    expect(plain.mesaNombre).toBe('Mesa 1');
  });
});
