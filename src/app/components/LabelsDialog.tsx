import { useEffect, useMemo, useState } from 'react';
import { Printer, Search } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { labelCode, modulesFor } from '../utils/barcodeLabel';
import { barcodeSvg, labelsHtml, printLabels, svgDataUrl } from '../utils/printLabels';
import type { Product } from '../utils/types';

interface LabelsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  products: Product[];
  /** Producto desde el que se abrió: empieza con una copia. */
  initialProductId?: string | null;
}

/** El código de la etiqueta, o por qué no se puede imprimir. */
function codeOf(product: Product) {
  const code = labelCode(product);
  try {
    modulesFor(code);
    return { code, error: '' };
  } catch (error) {
    return { code, error: (error as Error).message };
  }
}

/** Etiquetas con el código guardado en cada producto, para imprimir o guardar como PDF. */
export function LabelsDialog({ open, onOpenChange, products, initialProductId }: LabelsDialogProps) {
  const [copies, setCopies] = useState<Record<string, number>>({});
  const [search, setSearch] = useState('');
  const [showPrice, setShowPrice] = useState(false);
  const [onePerPage, setOnePerPage] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCopies(initialProductId ? { [initialProductId]: 1 } : {});
    setSearch('');
  }, [open, initialProductId]);

  // El producto desde el que se abrió va primero, para no tener que buscarlo.
  const rows = useMemo(
    () =>
      [...products]
        .sort((a, b) => Number(b.id === initialProductId) - Number(a.id === initialProductId))
        .map(product => ({ product, ...codeOf(product) })),
    [products, initialProductId],
  );
  const term = search.trim().toLowerCase();
  const visible = rows.filter(
    row => !term || row.product.name.toLowerCase().includes(term) || row.code.value.toLowerCase().includes(term),
  );
  const chosen = rows.filter(row => !row.error && (copies[row.product.id] ?? 0) > 0);
  const total = chosen.reduce((sum, row) => sum + copies[row.product.id], 0);
  const preview = chosen[0];

  const print = () =>
    printLabels(
      labelsHtml(
        chosen.map(row => ({ product: row.product, copies: copies[row.product.id] })),
        { showPrice, onePerPage },
      ),
    );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Etiquetas de productos</DialogTitle>
          <DialogDescription>
            Usa el código guardado en cada producto, con sus ceros iniciales; si no tiene, el SKU. Elige cuántas copias
            quieres e imprime, o guarda como PDF desde el mismo diálogo.
          </DialogDescription>
        </DialogHeader>

        {preview && (
          <div className="mx-auto w-full max-w-[16rem] rounded-xl border border-border bg-white p-3 text-center text-black">
            <p className="truncate text-sm font-semibold">{preview.product.name}</p>
            <img
              alt={`Código de ${preview.product.name}`}
              src={svgDataUrl(barcodeSvg(preview.code))}
              className="my-1 h-14 w-full"
            />
            <p className="text-xs tracking-wide">
              {preview.code.value} · {preview.code.format}
            </p>
          </div>
        )}

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <Input
            placeholder="Buscar producto o código…"
            value={search}
            onChange={event => setSearch(event.target.value)}
            className="pl-9"
          />
        </div>
        <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-xl border border-border">
          {visible.map(({ product, code, error }) => (
            <li key={product.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{product.name}</p>
                <p className={`truncate text-xs ${error ? 'text-red-600' : 'text-muted-foreground'}`}>
                  {error || `${code.value} · ${code.format}${product.barcode?.trim() ? '' : ' (SKU)'}`}
                </p>
              </div>
              <Input
                type="number"
                min={0}
                max={500}
                disabled={!!error}
                aria-label={`Copias de ${product.name}`}
                value={copies[product.id] ?? 0}
                onChange={event =>
                  setCopies(current => ({
                    ...current,
                    [product.id]: Math.min(500, Math.max(0, Math.floor(Number(event.target.value) || 0))),
                  }))
                }
                className="h-9 w-20 text-center"
              />
            </li>
          ))}
          {!visible.length && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Sin resultados</li>}
        </ul>

        <div className="flex flex-col gap-2 text-sm sm:flex-row sm:gap-6">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={showPrice} onChange={event => setShowPrice(event.target.checked)} />
            Mostrar el precio
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={onePerPage} onChange={event => setOnePerPage(event.target.checked)} />
            Impresora de etiquetas (una por página, 60 × 32 mm)
          </label>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
          <Button onClick={print} disabled={!total} className="bg-orange-600 text-white hover:bg-orange-700">
            <Printer className="mr-2 h-4 w-4" />
            {total ? `Imprimir ${total} ${total === 1 ? 'etiqueta' : 'etiquetas'}` : 'Elige las copias'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
