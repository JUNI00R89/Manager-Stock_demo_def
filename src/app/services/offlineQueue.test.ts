import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushQueuedOperations, queuedOperations, sendOrQueue, withRealIds } from './offlineQueue';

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
});
