import { useEffect, useState, type FormEvent } from 'react';
import { ExternalLink, LoaderCircle, QrCode } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { getPlatformQrLinks, updatePlatformQrLink, type QrLinkRecord } from '../../services/qrLinks';
import { getErrorMessage } from '../../utils/errors';

const SHORTCUTS = [
  { label: 'Página principal', destination: '/' },
  { label: 'Descargas', destination: '/descargas' },
  { label: 'Crear cuenta', destination: '/register' },
];

/** Igual que el servidor (QrLinkPayload): un camino de la web o un link https. */
function destinationProblem(value: string): string | null {
  const v = value.trim();
  if (v.startsWith('/') && !v.startsWith('//')) {
    return v === '/qr' || v.startsWith('/qr/') ? 'El QR no puede mandar a otro QR.' : null;
  }
  if (/^https:\/\/[^\s/]+\.\S+$/.test(v) && v.length <= 500) return null;
  return 'Escribe un camino que empiece por / o por https:// (por ejemplo /descargas).';
}

function QrLinkCard({ link, onSaved }: { link: QrLinkRecord; onSaved: (link: QrLinkRecord) => void }) {
  const [destination, setDestination] = useState(link.destination);
  const [saving, setSaving] = useState(false);
  const printedUrl = `${window.location.origin}/qr/${link.code}`;
  const problem = destinationProblem(destination);
  const changed = destination.trim() !== link.destination;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (problem || !changed) return;
    setSaving(true);
    try {
      const saved = await updatePlatformQrLink(link.code, destination.trim());
      onSaved(saved);
      setDestination(saved.destination);
      toast.success('Listo: el QR ya lleva al nuevo destino.');
    } catch (error) {
      toast.error(getErrorMessage(error, 'No se pudo cambiar el destino del QR.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="rounded-2xl border-slate-200 p-5 shadow-sm">
      <form onSubmit={save} className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
              <QrCode size={20} aria-hidden="true" />
            </span>
            <div>
              <p className="font-bold text-slate-900">QR del afiche impreso</p>
              <p className="text-sm text-slate-500">
                El QR abre siempre <span className="font-mono text-slate-700">{printedUrl}</span>
              </p>
            </div>
          </div>
          <a
            href={printedUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink size={15} aria-hidden="true" />
            Probar el QR
          </a>
        </div>

        <div className="space-y-2">
          <Label htmlFor={`qr-${link.code}`}>A dónde lleva el QR</Label>
          <Input
            id={`qr-${link.code}`}
            value={destination}
            onChange={event => setDestination(event.target.value)}
            placeholder="/ o https://…"
            aria-invalid={problem ? true : undefined}
            aria-describedby={`qr-${link.code}-help`}
            className="h-10 rounded-xl"
          />
          <p id={`qr-${link.code}-help`} className={`text-sm ${problem ? 'text-red-600' : 'text-slate-500'}`}>
            {problem ?? 'Un camino de esta web (como /descargas) o un link completo que empiece por https://.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {SHORTCUTS.map(shortcut => (
              <button
                key={shortcut.destination}
                type="button"
                onClick={() => setDestination(shortcut.destination)}
                className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                {shortcut.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            {link.updatedAt
              ? `Último cambio: ${new Date(link.updatedAt).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' })}`
              : ''}
          </p>
          <Button type="submit" disabled={saving || !changed || Boolean(problem)} className="rounded-xl">
            {saving && <LoaderCircle size={15} className="mr-2 animate-spin" aria-hidden="true" />}
            Guardar destino
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function QrLinksPanel() {
  const [links, setLinks] = useState<QrLinkRecord[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getPlatformQrLinks()
      .then(setLinks)
      .catch(err => setError(getErrorMessage(err, 'No se pudo cargar el QR.')));
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">QR del afiche</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          El afiche ya está impreso y su QR no cambia. Aquí eliges a dónde lleva a quien lo escanee; el cambio vale de
          inmediato.
        </p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!links && !error && <LoaderCircle className="animate-spin text-slate-400" aria-label="Cargando" />}
      {links?.map(link => (
        <QrLinkCard
          key={link.code}
          link={link}
          onSaved={saved =>
            setLinks(current => current?.map(item => (item.code === saved.code ? saved : item)) ?? null)
          }
        />
      ))}
    </div>
  );
}
