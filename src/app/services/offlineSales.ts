/**
 * Ventas del punto de venta hechas sin conexión.
 *
 * Se guardan en este equipo y se envían al servidor cuando vuelve internet, con la
 * misma clave de idempotencia: si una venta ya había llegado, el servidor devuelve
 * la existente en lugar de duplicarla. Con la caja abierta y sin fiado.
 */
import type { CreateSaleInput } from './dataService';

const STORAGE_KEY = 'manager_stock_offline_sales';
export const OFFLINE_SALES_EVENT = 'manager-stock-offline-sales';

export interface OfflineSale {
  key: string;
  userId: string;
  queuedAt: string;
  total: number;
  request: CreateSaleInput;
  /** Mensaje del servidor si la rechazó; queda para revisión y no se reintenta sola. */
  error?: string;
}

function readAll(): OfflineSale[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(sales: OfflineSale[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sales));
  window.dispatchEvent(new Event(OFFLINE_SALES_EVENT));
}

/**
 * Efectivo, tarjeta, pago digital, transferencia o mixto, con caja abierta. El fiado no:
 * el cupo del cliente se revisa en el servidor. Tampoco el cobro de citas.
 */
export function canSellOffline(request: CreateSaleInput): boolean {
  return (
    request.paymentMethod !== 'credit' &&
    !request.payments?.some(part => part.method === 'credit') &&
    !request.appointmentIds?.length &&
    Boolean(request.cashSessionId && request.idempotencyKey)
  );
}

export function queueOfflineSale(userId: string, request: CreateSaleInput, total: number): OfflineSale {
  const sale: OfflineSale = {
    key: request.idempotencyKey!,
    userId,
    queuedAt: new Date().toISOString(),
    total,
    request: { ...request, offlineCreatedAt: new Date().toISOString() },
  };
  writeAll([...readAll().filter(s => s.key !== sale.key), sale]);
  return sale;
}

export function offlineSales(userId: string): OfflineSale[] {
  return readAll().filter(s => s.userId === userId);
}

export function discardOfflineSale(key: string) {
  writeAll(readAll().filter(s => s.key !== key));
}

let flushing: Promise<number> | null = null;

/**
 * Envía las ventas pendientes del usuario, en orden. Se detiene al primer problema de red;
 * una venta que el servidor rechaza (4xx) queda marcada con el motivo para revisarla.
 * Devuelve cuántas se enviaron.
 */
export function flushOfflineSales(
  userId: string,
  send: (request: CreateSaleInput) => Promise<unknown>,
): Promise<number> {
  if (flushing) return flushing;
  flushing = (async () => {
    let sent = 0;
    for (const sale of offlineSales(userId)) {
      if (sale.error) continue;
      try {
        await send(sale.request);
        discardOfflineSale(sale.key);
        sent += 1;
      } catch (error) {
        const status = error && typeof error === 'object' && 'status' in error ? Number(error.status) : 0;
        if (status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429) {
          writeAll(readAll().map(s => (s.key === sale.key ? { ...s, error: (error as Error).message } : s)));
          continue;
        }
        break; // sin conexión, sesión vencida o error del servidor: se reintenta después
      }
    }
    return sent;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}
