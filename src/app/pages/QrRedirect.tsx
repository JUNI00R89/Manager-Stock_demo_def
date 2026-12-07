import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { LoaderCircle } from 'lucide-react';
import { getPublicQrDestination, leaveTo } from '../services/qrLinks';

/** /qr/<code>: a dónde lleva el QR impreso. Si el servidor no responde, abre la página principal. */
export function QrRedirect() {
  const { code = '' } = useParams();
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    getPublicQrDestination(code)
      .then(destination => {
        if (cancelled) return;
        if (destination.startsWith('https://')) leaveTo(destination);
        else navigate(destination, { replace: true });
      })
      .catch(() => {
        if (!cancelled) navigate('/', { replace: true });
      });
    return () => {
      cancelled = true;
    };
  }, [code, navigate]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 p-6 text-center">
      <LoaderCircle className="h-8 w-8 animate-spin text-orange-500" aria-hidden="true" />
      <p className="text-lg font-semibold text-slate-800">Abriendo Manager Stock…</p>
      {/* El servidor gratis se duerme: la primera visita puede tardar casi un minuto. */}
      <p className="max-w-sm text-sm text-slate-500">Puede tardar unos segundos la primera vez.</p>
      <Link to="/" replace className="text-sm font-medium text-orange-600 underline">
        Ir ahora a la página principal
      </Link>
    </main>
  );
}
