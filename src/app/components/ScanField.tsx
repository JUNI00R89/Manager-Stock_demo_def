import { useId, useState } from 'react';
import { ScanLine } from 'lucide-react';
import { Input } from './ui/input';
import { ScanStatus, type ScanResult } from './ScanStatus';
import { findProductByCode, type Scannable } from '../utils/scanCode';
import { useScannerKeys, useScannerTarget } from '../utils/useScannerKeys';

/** Lo que hizo la pantalla con el producto leído. */
export type ScanOutcome =
  | { kind: 'added'; quantity: number }
  | { kind: 'noStock'; stock: number }
  | { kind: 'warning'; message: string };

interface ScanFieldProps<P extends Scannable> {
  products: P[];
  /** Agrega el producto (o suma uno si ya está) y dice qué pasó. */
  onScan: (product: P) => ScanOutcome;
  placeholder?: string;
  /** Recibe también las lecturas cuando ningún campo tiene el cursor. Solo fuera de diálogos. */
  captureWhenIdle?: boolean;
  autoFocus?: boolean;
}

/**
 * El campo de escaneo de todas las pantallas que eligen productos (bodega, hotel, servicios, devoluciones…):
 * la misma búsqueda que la caja, el mismo indicador «Lector listo» y los mismos mensajes.
 */
export function ScanField<P extends Scannable>({
  products,
  onScan,
  placeholder,
  captureWhenIdle = false,
  autoFocus,
}: ScanFieldProps<P>) {
  const id = useId();
  const [code, setCode] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const target = useScannerTarget(id);

  const handle = (raw: string) => {
    const value = raw.trim();
    if (!value) return;
    const at = Date.now();
    const product = findProductByCode(products, value);
    if (!product) return setResult({ kind: 'unknown', code: value, at });
    const outcome = onScan(product);
    if (outcome.kind === 'added')
      setResult({ kind: 'added', name: product.name, quantity: outcome.quantity, at, inCart: false });
    else if (outcome.kind === 'noStock') setResult({ kind: 'noStock', name: product.name, stock: outcome.stock, at });
    else setResult({ kind: 'warning', message: outcome.message, at });
  };
  useScannerKeys(handle, captureWhenIdle);

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <ScanLine className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={id}
          aria-label="Escanear código"
          value={code}
          autoFocus={autoFocus}
          onChange={event => setCode(event.target.value)}
          onKeyDown={event => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            handle(code);
            setCode('');
          }}
          placeholder={placeholder ?? 'Escanea o escribe el código de barras o SKU…'}
          className="h-11 rounded-xl pl-9"
        />
      </div>
      <ScanStatus
        target={captureWhenIdle ? target : target === 'search' ? 'search' : 'paused'}
        result={result}
        onFocusSearch={() => document.getElementById(id)?.focus()}
      />
    </div>
  );
}
