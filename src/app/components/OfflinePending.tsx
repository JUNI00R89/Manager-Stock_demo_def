import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { formatMoney as money } from '../utils/restaurantFormat';
import {
  discardQueuedOperation,
  flushAllPending,
  OFFLINE_OPERATIONS_EVENT,
  queuedOperations,
  sentMessage,
  type QueuedOperation,
} from '../services/offlineQueue';
import { discardOfflineSale, OFFLINE_SALES_EVENT, offlineSales, type OfflineSale } from '../services/offlineSales';

/**
 * Lo hecho sin conexión que falta enviar, en cualquier pantalla y para cualquier negocio.
 * Lo que el servidor rechazó se muestra con su motivo para corregirlo a mano o descartarlo.
 */
export function OfflinePending({ userId }: { userId: string }) {
  const [sales, setSales] = useState<OfflineSale[]>(() => offlineSales(userId));
  const [operations, setOperations] = useState<QueuedOperation[]>(() => queuedOperations(userId));
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const refresh = () => {
      setSales(offlineSales(userId));
      setOperations(queuedOperations(userId));
    };
    refresh();
    window.addEventListener(OFFLINE_SALES_EVENT, refresh);
    window.addEventListener(OFFLINE_OPERATIONS_EVENT, refresh);
    return () => {
      window.removeEventListener(OFFLINE_SALES_EVENT, refresh);
      window.removeEventListener(OFFLINE_OPERATIONS_EVENT, refresh);
    };
  }, [userId]);

  const total = sales.length + operations.length;
  if (!total) return null;
  const rejected = [
    ...sales
      .filter(sale => sale.error)
      .map(sale => ({
        key: sale.key,
        label: `Venta de ${money(sale.total)}`,
        at: sale.queuedAt,
        error: sale.error,
        discard: () => discardOfflineSale(sale.key),
      })),
    ...operations
      .filter(op => op.error)
      .map(op => ({
        key: op.key,
        label: op.label,
        at: op.queuedAt,
        error: op.error,
        discard: () => discardQueuedOperation(op.key),
      })),
  ];
  const waiting = total - rejected.length;

  const sendNow = async () => {
    setSending(true);
    try {
      const message = sentMessage(await flushAllPending(userId));
      if (message) toast.success(message);
      else if (waiting) toast.error('Todavía no hay conexión con el servidor.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div role="status" className="mb-4 space-y-2 rounded-xl border border-amber-300 bg-amber-500/10 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">
          {waiting > 0 && `${waiting} ${waiting === 1 ? 'cosa hecha' : 'cosas hechas'} sin conexión por enviar`}
          {waiting > 0 && rejected.length > 0 && ' · '}
          {rejected.length > 0 &&
            `${rejected.length} ${rejected.length === 1 ? 'rechazada' : 'rechazadas'} por revisar`}
        </p>
        {waiting > 0 && (
          <Button size="sm" variant="outline" className="min-h-11" disabled={sending} onClick={() => void sendNow()}>
            Enviar ahora
          </Button>
        )}
      </div>
      {waiting > 0 && (
        <ul className="list-disc pl-5 text-muted-foreground">
          {[
            ...sales
              .filter(sale => !sale.error)
              .map(sale => ({ key: sale.key, label: `Venta de ${money(sale.total)}` })),
            ...operations.filter(op => !op.error).map(op => ({ key: op.key, label: op.label })),
          ].map(item => (
            <li key={item.key}>{item.label}</li>
          ))}
        </ul>
      )}
      {rejected.map(item => (
        <div key={item.key} className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-destructive">
            {item.label} · {new Date(item.at).toLocaleString('es-CO')}: {item.error}
          </p>
          <Button
            size="sm"
            variant="ghost"
            className="min-h-11"
            onClick={() => {
              if (window.confirm('¿Descartar esto? No quedará registrado en el servidor.')) item.discard();
            }}
          >
            Descartar
          </Button>
        </div>
      ))}
    </div>
  );
}
