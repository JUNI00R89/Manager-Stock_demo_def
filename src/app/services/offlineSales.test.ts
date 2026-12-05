import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreateSaleInput } from './dataService';
import { canSellOffline, discardOfflineSale, flushOfflineSales, offlineSales, queueOfflineSale } from './offlineSales';

const sale = (key: string, extra: Partial<CreateSaleInput> = {}): CreateSaleInput => ({
  items: [{ productId: 'P1', quantity: 1 }],
  paymentMethod: 'cash',
  idempotencyKey: key,
  cashSessionId: 'CAJ-1',
  ...extra,
});

const httpError = (status: number, message: string) => Object.assign(new Error(message), { status });

describe('ventas sin conexión', () => {
  beforeEach(() => localStorage.clear());

  it('acepta todo lo que se cobra en el momento, con caja abierta; el fiado no', () => {
    expect(canSellOffline(sale('k1'))).toBe(true);
    expect(canSellOffline(sale('k2', { paymentMethod: 'digital', paymentProvider: 'nequi' }))).toBe(true);
    expect(canSellOffline(sale('k4', { paymentMethod: 'card' }))).toBe(true);
    const cashAndCard = [
      { method: 'cash', amount: 1000 },
      { method: 'card', amount: 2000 },
    ] as const;
    expect(canSellOffline(sale('k7', { paymentMethod: 'split', payments: [...cashAndCard] }))).toBe(true);
    expect(canSellOffline(sale('k3', { paymentMethod: 'credit' }))).toBe(false);
    const withCredit = [
      { method: 'cash', amount: 1000 },
      { method: 'credit', amount: 2000 },
    ] as const;
    expect(canSellOffline(sale('k8', { paymentMethod: 'split', payments: [...withCredit] }))).toBe(false);
    expect(canSellOffline(sale('k5', { cashSessionId: null }))).toBe(false);
    expect(canSellOffline(sale('k6', { appointmentIds: ['CITA-1'] }))).toBe(false);
  });

  it('guarda la venta con su hora y la clave original, separada por usuario', () => {
    queueOfflineSale('U1', sale('k1'), 5000);
    queueOfflineSale('U2', sale('k2'), 3000);
    const [mine] = offlineSales('U1');
    expect(offlineSales('U1')).toHaveLength(1);
    expect(mine.request.idempotencyKey).toBe('k1');
    expect(Date.parse(mine.request.offlineCreatedAt!)).not.toBeNaN();
  });

  it('envía en orden y deja de intentar al primer corte de red', async () => {
    queueOfflineSale('U1', sale('k1'), 1);
    queueOfflineSale('U1', sale('k2'), 1);
    queueOfflineSale('U1', sale('k3'), 1);
    const send = vi.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await flushOfflineSales('U1', send)).toBe(1);
    expect(send).toHaveBeenCalledTimes(2);
    expect(offlineSales('U1').map(s => s.key)).toEqual(['k2', 'k3']);
  });

  it('una venta rechazada queda marcada para revisión y las demás siguen', async () => {
    queueOfflineSale('U1', sale('k1'), 1);
    queueOfflineSale('U1', sale('k2'), 1);
    const send = vi.fn().mockRejectedValueOnce(httpError(409, 'La caja ya está cerrada.')).mockResolvedValueOnce({});
    expect(await flushOfflineSales('U1', send)).toBe(1);
    const [left] = offlineSales('U1');
    expect(left.key).toBe('k1');
    expect(left.error).toBe('La caja ya está cerrada.');
    // No se reintenta sola; se puede descartar a mano.
    expect(await flushOfflineSales('U1', send)).toBe(0);
    discardOfflineSale('k1');
    expect(offlineSales('U1')).toEqual([]);
  });

  it('una sesión vencida o un error del servidor no la marcan como rechazada', async () => {
    queueOfflineSale('U1', sale('k1'), 1);
    await flushOfflineSales('U1', vi.fn().mockRejectedValue(httpError(401, 'Sesión vencida')));
    await flushOfflineSales('U1', vi.fn().mockRejectedValue(httpError(503, 'Caído')));
    expect(offlineSales('U1')[0].error).toBeUndefined();
  });
});
