import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushQueuedOperations, queuedOperations, sendOrQueue, withOfflineOrders, withRealIds } from './offlineQueue';
import { queueOfflineSale } from './offlineSales';
import type { OrderRecord } from './dataService';

const offline = () => vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
const reply = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe('operaciones hechas sin internet', () => {
  beforeEach(() => localStorage.setItem('manager_stock_auth_user', JSON.stringify({ id: 'U1' })));
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('con conexión se envía con su clave y no queda pendiente', async () => {
    const fetchMock = reply(201, { id: 'C1' });
    vi.stubGlobal('fetch', fetchMock);
    const result = await sendOrQueue({ label: 'Cliente', path: '/customers', method: 'POST', body: {} }, { id: 'x' });
    expect(result).toEqual({ id: 'C1' });
    expect(fetchMock.mock.calls[0][1].headers['Idempotency-Key']).toBeTruthy();
    expect(queuedOperations('U1')).toHaveLength(0);
  });

  it('sin red se guarda, y al volver se envía con la misma clave', async () => {
    offline();
    const result = await sendOrQueue(
      { label: 'Cliente', path: '/customers', method: 'POST', body: { name: 'Ana' } },
      { id: 'pendiente-1' },
    );
    expect(result).toEqual({ id: 'pendiente-1', queued: true });
    const [op] = queuedOperations('U1');
    expect(op.label).toBe('Cliente');

    const fetchMock = reply(201, { id: 'C1' });
    vi.stubGlobal('fetch', fetchMock);
    expect(await flushQueuedOperations('U1')).toBe(1);
    expect(fetchMock.mock.calls[0][1].headers['Idempotency-Key']).toBe(op.key);
    expect(queuedOperations('U1')).toHaveLength(0);
  });

  it('lo creado sin red recibe su id real y las ventas que lo usaban lo toman', async () => {
    offline();
    await sendOrQueue(
      { label: 'Cliente', path: '/customers', method: 'POST', body: {}, pendingId: 'pendiente-1' },
      { id: 'pendiente-1' },
    );
    vi.stubGlobal('fetch', reply(201, { id: 'C9' }));
    await flushQueuedOperations('U1');
    expect(withRealIds({ customerId: 'pendiente-1', items: [{ id: 'P1' }] })).toEqual({
      customerId: 'C9',
      items: [{ id: 'P1' }],
    });
  });

  it('si el servidor la rechaza queda marcada y no detiene las demás', async () => {
    offline();
    await sendOrQueue({ label: 'Salida', path: '/inventory/exits', method: 'POST', body: {} }, {});
    await sendOrQueue({ label: 'Entrada', path: '/inventory/entries', method: 'POST', body: {} }, {});
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(new Response('{"detail":"Stock insuficiente"}', { status: 409 }))
        .mockResolvedValueOnce(new Response('{"id":"E1"}', { status: 201 })),
    );
    expect(await flushQueuedOperations('U1')).toBe(1);
    const [rejected] = queuedOperations('U1');
    expect(rejected.label).toBe('Salida');
    expect(rejected.error).toBe('Stock insuficiente');
  });

  it('un error del servidor (5xx) no la descarta: se reintenta luego', async () => {
    offline();
    await sendOrQueue({ label: 'Entrada', path: '/inventory/entries', method: 'POST', body: {} }, {});
    vi.stubGlobal('fetch', reply(503, { detail: 'caído' }));
    expect(await flushQueuedOperations('U1')).toBe(0);
    expect(queuedOperations('U1')[0].error).toBeUndefined();
  });

  it('cada persona solo ve y envía lo suyo', async () => {
    offline();
    await sendOrQueue({ label: 'Entrada', path: '/inventory/entries', method: 'POST', body: {} }, {});
    expect(queuedOperations('U2')).toHaveLength(0);
  });

  it('un pedido de mesa hecho sin red se ve en el salón con nombre y precio, y desaparece al cobrarlo', async () => {
    localStorage.setItem('manager_stock_offline_products', JSON.stringify([{ id: 'P1', name: 'Arepa', price: 5000 }]));
    offline();
    await sendOrQueue(
      {
        label: 'Pedido mesa 3',
        path: '/orders',
        method: 'POST',
        body: { channel: 'table', tableNumber: 3, items: [{ productId: 'P1', quantity: 2 }] },
        pendingId: 'pendiente-pedido',
      },
      {},
    );
    const server = { id: 'PED-1', status: 'received', items: [] } as unknown as OrderRecord;
    const [kept, local] = withOfflineOrders([server]);
    expect(kept.id).toBe('PED-1');
    expect(local).toMatchObject({ id: 'pendiente-pedido', tableNumber: 3, total: 10000 });
    expect(local.items[0]).toMatchObject({ productName: 'Arepa', quantity: 2, unitPrice: 5000 });

    queueOfflineSale(
      'U1',
      { items: [], orderIds: ['pendiente-pedido', 'PED-1'], idempotencyKey: 'cobro-mesa-3' },
      10000,
    );
    expect(withOfflineOrders([server])).toEqual([]);

    // Al volver: primero llega el pedido y el cobro sale con su id real.
    vi.stubGlobal('fetch', reply(201, { id: 'PED-2' }));
    await flushQueuedOperations('U1');
    expect(withRealIds({ orderIds: ['pendiente-pedido', 'PED-1'] })).toEqual({ orderIds: ['PED-2', 'PED-1'] });
  });
});
