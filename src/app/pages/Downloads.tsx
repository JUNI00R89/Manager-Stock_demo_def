import { Link } from 'react-router';
import { installHelp, useInstallMode } from '../services/installApp';
import { installWithNotice } from '../components/InstallApp';
import {
  ArrowLeft,
  Download,
  Monitor,
  Smartphone,
  Apple,
  Laptop,
  Globe,
  CheckCircle2,
  Clock3,
  ScanLine,
} from 'lucide-react';

// Los instaladores se publican en GitHub Releases. «latest» es la última versión publicada (no la de prueba);
// cada versión debe llevar los archivos con estos mismos nombres para que los enlaces no cambien.
const RELEASES = 'https://github.com/JUNI00R89/Manager-Stock_demo_def/releases/latest/download';

interface Platform {
  name: string;
  format: string;
  icon: typeof Monitor;
  status: string;
  detail: string;
  download?: { url: string; label: string };
}

const platforms: Platform[] = [
  {
    name: 'Android',
    format: 'APK · Android 7 o superior',
    icon: Smartphone,
    status: 'Disponible',
    detail:
      'Manager Stock en el celular o la tablet, conectado a tu cuenta. Al abrir el archivo, Android puede pedir permiso para instalar apps de este origen.',
    download: { url: `${RELEASES}/Manager-Stock-Android.apk`, label: 'Descargar Manager Stock para Android' },
  },
  {
    name: 'Lector de códigos',
    format: 'APK · Android 9 o superior con Bluetooth',
    icon: ScanLine,
    status: 'Disponible',
    detail:
      'Convierte el celular en lector de códigos de barras y QR para la caja del computador, por Bluetooth y sin internet. Algunos fabricantes no habilitan el modo teclado Bluetooth.',
    download: { url: `${RELEASES}/Lector-Manager-Stock.apk`, label: 'Descargar el lector de códigos' },
  },
  {
    name: 'Windows',
    format: 'Instalador .exe',
    icon: Monitor,
    status: 'Próximamente',
    detail: 'Mientras tanto, instala la app web desde el navegador: en el computador funciona igual.',
  },
  {
    name: 'iPhone y iPad',
    format: 'App Store',
    icon: Apple,
    status: 'No disponible',
    detail: 'Usa la app web: en Safari, Compartir → Agregar a inicio.',
  },
  {
    name: 'Linux',
    format: 'AppImage / DEB',
    icon: Laptop,
    status: 'Próximamente',
    detail: 'Mientras tanto, instala la app web desde el navegador.',
  },
];

export function Downloads() {
  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top_right,rgba(20,112,110,.14),transparent_42%),linear-gradient(140deg,#f8fafc,#edf4f4)] px-4 py-8 text-slate-900 sm:px-6 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 transition hover:text-slate-950"
        >
          <ArrowLeft size={16} />
          Volver a MANAGER STOCK
        </Link>
        <header className="mt-8 max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-teal-700/15 bg-white/80 px-3 py-1.5 text-xs font-semibold text-teal-800">
            <Download size={14} />
            Centro oficial de descargas
          </span>
          <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl">MANAGER STOCK en tus dispositivos.</h1>
          <p className="mt-4 text-base leading-7 text-slate-600">
            La app web se instala en cualquier computador, celular o tablet. En Android también puedes descargar la app
            y el lector de códigos.
          </p>
        </header>
        <WebAppCard />
        <h2 className="mt-10 text-sm font-semibold uppercase tracking-wide text-slate-500">Instaladores</h2>
        <section className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {platforms.map(platform => {
            const Icon = platform.icon;
            const available = !!platform.download;
            return (
              <article
                key={platform.name}
                aria-label={platform.name}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-6"
              >
                <div className="flex items-start justify-between gap-4">
                  <span className="rounded-2xl bg-teal-50 p-3 text-teal-800">
                    <Icon size={24} />
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${available ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}
                  >
                    {available ? <CheckCircle2 size={13} /> : <Clock3 size={13} />} {platform.status}
                  </span>
                </div>
                <h2 className="mt-4 text-xl font-bold">{platform.name}</h2>
                <p className="mt-1 text-sm font-medium text-slate-500">{platform.format}</p>
                <p className="mt-3 min-h-12 text-sm leading-6 text-slate-600">{platform.detail}</p>
                {platform.download ? (
                  <a
                    href={platform.download.url}
                    className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800"
                  >
                    <Download size={16} /> {platform.download.label}
                  </a>
                ) : (
                  <p className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-center text-sm font-semibold text-slate-500">
                    Sin archivo de instalación
                  </p>
                )}
              </article>
            );
          })}
        </section>
        <section className="mt-6 rounded-2xl border border-teal-900/10 bg-slate-950 p-6 text-white sm:p-8">
          <div className="flex items-start gap-4">
            <span className="rounded-xl bg-white/10 p-3 text-teal-200">
              <Globe size={22} />
            </span>
            <div>
              <h2 className="text-xl font-semibold">Accede a la plataforma web</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
                También puedes usarla directo en el navegador, sin instalar nada: entra con tu cuenta desde cualquier
                equipo.
              </p>
              <Link
                to="/login"
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-300 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-teal-200"
              >
                Abrir inicio de sesión <ArrowLeft size={15} className="rotate-180" />
              </Link>
            </div>
          </div>
        </section>
        <p className="mt-6 text-xs leading-5 text-slate-500">
          Los archivos APK se instalan fuera de Google Play: descárgalos solo desde esta página. Todavía no hay
          publicaciones en tiendas de aplicaciones.
        </p>
      </div>
    </main>
  );
}

/** La app web instalable (PWA): un clic donde el navegador lo permite; si no, los pasos de ese navegador. */
function WebAppCard() {
  const mode = useInstallMode();
  const help = installHelp();
  return (
    <section
      aria-labelledby="app-web-title"
      className="mt-9 rounded-2xl border-2 border-teal-700/25 bg-white p-5 shadow-sm sm:p-7"
    >
      <div className="flex items-start justify-between gap-4">
        <span className="rounded-2xl bg-teal-50 p-3 text-teal-800">
          <Globe size={24} />
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          <CheckCircle2 size={13} /> Disponible
        </span>
      </div>
      <h2 id="app-web-title" className="mt-4 text-2xl font-bold">
        App web
      </h2>
      <p className="mt-1 text-sm font-medium text-slate-500">Windows, Mac, Linux, Android, iPhone y iPad</p>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
        Se instala desde el navegador en segundos: queda con su ícono, abre en su propia ventana, se actualiza sola y el
        punto de venta sigue funcionando aunque se caiga el internet.
      </p>
      {mode === 'installed' ? (
        <p className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 size={16} /> La app ya está instalada en este equipo.
        </p>
      ) : mode === 'prompt' ? (
        <button
          type="button"
          onClick={() => void installWithNotice()}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-800"
        >
          <Download size={16} /> Instalar la app web
        </button>
      ) : (
        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          <p className="font-semibold text-slate-900">
            {help.ios ? 'Para instalarla en iPhone o iPad (desde Safari):' : 'Para instalarla en este navegador:'}
          </p>
          <p className="mt-1 leading-6">{help.steps}</p>
        </div>
      )}
    </section>
  );
}
