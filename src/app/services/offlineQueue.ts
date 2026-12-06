/**
 * Operaciones hechas sin conexión (clientes nuevos, movimientos de bodega, consumos y
 * limpieza del hotel, citas atendidas, pedidos de mesa).
 *
 * Si no hay red, la operación se guarda en este equipo y se envía sola cuando vuelve
 * internet, con su clave Idempotency-Key: si ya había llegado, el servidor responde lo
 * mismo sin repetirla. Lo que el servidor rechaza (4xx) queda marcado para revisarlo.
 *
 * Lo creado sin conexión lleva un id provisional «pendiente-…». Al enviarlo, el id real
 * se anota para que las operaciones y ventas que lo usaban lleguen con el id correcto.
 */
import {
  api,
  dataService,
  NoConnectionError,
  OFFLINE_CACHE_KEYS,
  type CreateOrderInput,
  type OrderRecord,
} from './dataService';
import type { Product } from '../utils/types';
import { flushOfflineSales, offlineSales } from './offlineSales';

const STORAGE_KEY = 'manager_stock_offline_operations';
const IDS_KEY = 'manager_stock_offline_ids';
export const OFFLINE_OPERATIONS_EVENT = 'manager-stock-offline-operations';
export const PENDING_ID_PREFIX = 'pendiente-';

export interface QueuedOperation {
  key: string;
  userId: string;
  /** Texto para la lista de pendientes, p. ej. «Cliente nuevo: Ana». */
  label: string;
  path: string;
  method: 'POST' | 'PUT' | 'PATCH';
  body: unknown;
  queuedAt: string;
  /** Id provisional que esta operación crea; el real se anota al enviarla. */
  pendingId?: string;
  error?: string;
}

function read<T>(key: string, fallback: T): T {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || 'null');
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function readAll(): QueuedOperation[] {
  const list = read<QueuedOperation[]>(STORAGE_KEY, []);
  return Array.isArray(list) ? list : [];
}

function writeAll(list: QueuedOperation[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(OFFLINE_OPERATIONS_EVENT));
}

function currentUserId(): string {
  return read<{ id?: string } | null>('manager_stock_auth_user', null)?.id || '';
}

export function newOperationKey(): string {
  return globalThis.crypto?.randomUUID?.() ?? `op-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Cambia en un texto, objeto o lista los ids provisionales que ya tienen id real. */
export function withRealIds<T>(value: T): T {
  const ids = read<Record<string, string>>(IDS_KEY, {});
  if (!Object.keys(ids).length) return value;
  const fix = (item: unknown): unknown => {
    if (typeof item === 'string') return ids[item] ?? item;
    if (Array.isArray(item)) return item.map(fix);
    if (item && typeof item === 'object') return Object.fromEntries(Object.entries(item).map(([k, v]) => [k, fix(v)]));
    return item;
  };
  return fix(value) as T;
}

function rememberRealId(pendingId: string, realId: string) {
  localStorage.setItem(IDS_KEY, JSON.stringify({ ...read<Record<string, string>>(IDS_KEY, {}), [pendingId]: realId }));
}

/**
 * Envía la operación; si no hay conexión la guarda y devuelve `offline` (lo que la pantalla
 * muestra mientras tanto) marcado con `queued: true`. Cualquier otro error se lanza igual.
 */
export async function sendOrQueue<T extends object>(
  op: { label: string; path: string; method: QueuedOperation['method']; body: unknown; pendingId?: string },
  offline: T,
): Promise<T & { queued?: true }> {
  const key = newOperationKey();
  try {
    return await api<T>(withRealIds(op.path), {
      method: op.method,
      body: JSON.stringify(withRealIds(op.body)),
      headers: { 'Idempotency-Key': key },
    });
  } catch (error) {
    // NoConnectionError también cubre «se envió pero no llegó respuesta»: reenviar con la misma clave es seguro.
    if (!(error instanceof NoConnectionError)) throw error;
    const userId = currentUserId();
    if (!userId) throw error;
    writeAll([...readAll(), { ...op, key, userId, queuedAt: new Date().toISOString() }]);
    return { ...offline, queued: true };
  }
}

export function queuedOperations(userId: string): QueuedOperation[] {
  return readAll().filter(op => op.userId === userId);
}

export function discardQueuedOperation(key: string) {
  writeAll(readAll().filter(op => op.key !== key));
}

let flushing: Promise<number> | null = null;

/** Envía en orden las operaciones pendientes del usuario. Devuelve cuántas llegaron. */
export function flushQueuedOperations(userId: string): Promise<number> {
  if (flushing) return flushing;
  flushing = (async () => {
    let sent = 0;
    for (const op of queuedOperations(userId)) {
      if (op.error) continue;
      try {
        const result = await api<{ id?: string } | null>(withRealIds(op.path), {
          method: op.method,
          body: JSON.stringify(withRealIds(op.body)),
          headers: { 'Idempotency-Key': op.key },
        });
        if (op.pendingId && result?.id) rememberRealId(op.pendingId, result.id);
        discardQueuedOperation(op.key);
        sent += 1;
      } catch (error) {
        const status = error && typeof error === 'object' && 'status' in error ? Number(error.status) : 0;
        if (status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429) {
          writeAll(readAll().map(o => (o.key === op.key ? { ...o, error: (error as Error).message } : o)));
          continue;
        }
        break; // sin red, sesión vencida o falla del servidor: se reintenta en la próxima revisión
      }
    }
    return sent;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Envía todo lo pendiente: primero las operaciones (p. ej. clientes nuevos), luego las ventas con sus ids reales. */
export async function flushAllPending(userId: string): Promise<{ operations: number; sales: number }> {
  const operations = await flushQueuedOperations(userId);
  const sales = await flushOfflineSales(userId, request => dataService.createSale(withRealIds(request)));
  return { operations, sales };
}

/** «Se envió lo hecho sin conexión: 2 ventas y 1 operación.» o null si no se envió nada. */
export function sentMessage({ operations, sales }: { operations: number; sales: number }): string | null {
  const parts = [
    sales && (sales === 1 ? '1 venta' : `${sales} ventas`),
    operations && (operations === 1 ? '1 operación' : `${operations} operaciones`),
  ].filter(Boolean);
  return parts.length ? `Se envió lo hecho sin conexión: ${parts.join(' y ')}.` : null;
}

/** Cuánto queda por enviar de esta persona (ventas y operaciones), incluidas las rechazadas. */
export function pendingCount(userId: string): number {
  return queuedOperations(userId).length + offlineSales(userId).length;
}

/**
 * Pedidos de mesa vistos en este equipo sin conexión: agrega los creados sin red (aún por enviar)
 * y quita los que ya se cobraron sin red. La cocina de otro equipo los ve cuando lleguen al servidor.
 */
export function withOfflineOrders(rows: OrderRecord[]): OrderRecord[] {
  const userId = currentUserId();
  const charged = new Set(
    offlineSales(userId)
      .filter(sale => !sale.error)
      .flatMap(sale => sale.request.orderIds ?? []),
  );
  // Nombre y precio salen de la última copia del catálogo guardada en el equipo.
  const catalog = read<Product[]>(OFFLINE_CACHE_KEYS.products, []);
  const pending = queuedOperations(userId)
    .filter(op => op.path === '/orders' && op.method === 'POST' && op.pendingId && !op.error)
    .map((op): OrderRecord => {
      const body = op.body as CreateOrderInput;
      const items = body.items.map(item => {
        const product = catalog.find(row => row.id === item.productId);
        return {
          productId: item.productId,
          productName: product?.name ?? 'Producto',
          quantity: item.quantity,
          unitPrice: product?.price ?? 0,
          notes: item.notes ?? '',
        };
      });
      return {
        id: op.pendingId!,
        channel: body.channel,
        customer: body.customer ?? '',
        phone: body.phone ?? '',
        address: body.address ?? '',
        status: 'received',
        notes: body.notes ?? '',
        total: items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
        created_at: op.queuedAt,
        tableId: body.tableId ?? null,
        tableNumber: body.tableNumber ?? null,
        waiter: body.waiter ?? '',
        restaurantMetadata: { ...body.restaurantMetadata, pendienteDeEnvio: true },
        items,
      };
    });
  return [...rows, ...pending].filter(order => !charged.has(order.id));
}
