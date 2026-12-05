import { afterEach, describe, expect, it, vi } from 'vitest';

const getOrders = vi.fn(async () => []);
vi.mock('../services/dataService', () => ({
  dataService: { getOrders, getTables: vi.fn(async () => []) },
  getBusinessConfig: vi.fn(async () => ({ taxRate: 0.19 })),
}));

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
