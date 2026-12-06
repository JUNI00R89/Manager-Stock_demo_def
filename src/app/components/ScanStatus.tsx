import { AlertTriangle, CheckCircle2, CircleSlash, ScanLine, SlidersHorizontal } from 'lucide-react';

/** Lo que pasó con la última lectura. `at` distingue dos lecturas iguales seguidas. */
export type ScanResult =
  /** inCart: false fuera de la caja (bodega, devoluciones…), donde no hay carrito. */
  | { kind: 'added'; name: string; quantity: number; at: number; inCart?: boolean }
  | { kind: 'unknown'; code: string; at: number }
  | { kind: 'noStock'; name: string; stock: number; at: number }
  | { kind: 'options'; name: string; at: number }
  | { kind: 'warning'; message: string; at: number };

interface ScanStatusProps {
  /** Dónde caerá la próxima lectura. Sin él (dentro de un diálogo) solo se muestra el resultado. */
  target?: 'search' | 'page' | 'paused';
  result: ScanResult | null;
  onFocusSearch: () => void;
  /** Solo si el usuario puede crear productos. */
  onCreate?: (code: string) => void;
  /** Hay atajo F2 al buscador (punto de venta). */
  f2?: boolean;
}

const units = (n: number) => `${n} ${n === 1 ? 'unidad' : 'unidades'}`;

/** Debajo del buscador: si el lector está listo y qué pasó con la última lectura. */
export function ScanStatus({ target, result, onFocusSearch, onCreate, f2 = false }: ScanStatusProps) {
  const ready = target !== 'paused';
  return (
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
      {target && (
        <button
          type="button"
          onClick={onFocusSearch}
          className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
            ready
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300'
          }`}
          title={`El lector de códigos escribe en el campo de escaneo.${f2 ? ' F2 lleva el cursor ahí.' : ''}`}
        >
          <ScanLine size={14} />
          {ready
            ? `Lector listo${f2 ? ' · F2' : ''}`
            : `Lector en pausa: el cursor está en otro campo. Toca aquí${f2 ? ' o pulsa F2' : ''}`}
        </button>
      )}
      <div role="status" aria-live="polite" className="min-h-[1.5rem] text-sm">
        {result?.kind === 'added' && (
          <span
            key={result.at}
            className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300"
          >
            <CheckCircle2 size={16} /> Añadido: {result.name} · {units(result.quantity)}
            {result.inCart === false ? '' : ' en el carrito'}
          </span>
        )}
        {result?.kind === 'unknown' && (
          <span
            key={result.at}
            className="inline-flex flex-wrap items-center gap-1.5 font-medium text-red-600 dark:text-red-400"
          >
            <CircleSlash size={16} /> El código {result.code} no está registrado
            {onCreate && (
              <button
                type="button"
                onClick={() => onCreate(result.code)}
                className="rounded-full border border-red-300 px-2 py-0.5 text-xs hover:bg-red-50 dark:border-red-800 dark:hover:bg-red-950/40"
              >
                Crear producto
              </button>
            )}
          </span>
        )}
        {result?.kind === 'noStock' && (
          <span
            key={result.at}
            className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300"
          >
            <AlertTriangle size={16} />
            {result.stock < 1
              ? `Sin existencias: ${result.name}`
              : `Sin existencias suficientes: ${result.name} (hay ${units(result.stock)} y ya están en el carrito)`}
          </span>
        )}
        {result?.kind === 'warning' && (
          <span
            key={result.at}
            className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-300"
          >
            <AlertTriangle size={16} /> {result.message}
          </span>
        )}
        {result?.kind === 'options' && (
          <span key={result.at} className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <SlidersHorizontal size={16} /> Elige las opciones de {result.name} para añadirlo
          </span>
        )}
      </div>
    </div>
  );
}
