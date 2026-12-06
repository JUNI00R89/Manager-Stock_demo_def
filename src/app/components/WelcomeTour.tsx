import { useCallback, useEffect, useLayoutEffect, useState, type CSSProperties } from 'react';
import { useAuth } from '../context/AuthContext';
import { termsPending } from './SessionGuards';
import { Button } from './ui/button';

/** Mi cuenta lo dispara para repetir el tutorial. */
export const RESTART_TOUR_EVENT = 'manager-stock-restart-tour';
// shortcut: se recuerda en este equipo; en otro equipo se vuelve a mostrar una vez. Pasar al servidor si molesta.
export const tourDoneKey = (userId: string) => `manager_stock_tour_${userId}`;

interface TourStep {
  title: string;
  text: string;
  /** Elemento al que apunta el globo; si no está visible (celular, módulo oculto) el globo va centrado. */
  target?: string;
}

const WELCOME: TourStep = {
  title: 'Bienvenido a Manager Stock',
  text: 'Te mostramos lo básico en menos de un minuto. Puedes saltarlo y volver a verlo desde Mi cuenta.',
};

const CONNECTION: TourStep = {
  title: 'Conexión',
  text: 'Este punto muestra la conexión con el servidor: verde, todo se guarda; rojo, no hay conexión. Si se pone rojo con la caja abierta, puedes seguir vendiendo en efectivo o con pago digital: las ventas se envían solas al volver internet.',
  target: '[data-tour="conexion"]',
};

const ACCOUNT: TourStep = {
  title: 'Tu cuenta',
  text: 'Aquí cambias tu contraseña, cierras sesiones en otros equipos, instalas la aplicación en este equipo y puedes repetir este tutorial.',
  target: 'button[aria-label="Mi cuenta"]',
};

const OWNER_STEPS: TourStep[] = [
  WELCOME,
  {
    title: 'Menú',
    text: 'Aquí están los módulos de tu negocio. Con «Personalizar menú» ocultas los que no uses.',
    target: '[data-sidebar-nav]',
  },
  {
    title: 'Productos',
    text: 'Crea tus productos con precio, costo y stock, o súbelos todos de una vez con «Importar desde Excel».',
    target: 'a[href="/products"]',
  },
  {
    title: 'Equipo',
    text: 'Crea cuentas para tus empleados. Cada uno entra con su correo y solo ve lo que su rol le permite.',
    target: 'a[href="/users-roles"]',
  },
  {
    title: 'Vender',
    text: 'Abre el punto de venta. Al empezar el día abre turno con el efectivo de la caja y al terminar ciérralo para cuadrarla.',
    target: 'button[aria-label="Abrir punto de venta"]',
  },
  CONNECTION,
  ACCOUNT,
];

const CASHIER_STEPS: TourStep[] = [
  WELCOME,
  {
    title: 'Punto de venta',
    text: 'Aquí vendes. Antes de la primera venta abre turno con el efectivo que hay en la caja; busca o escanea el producto y cobra.',
    target: 'button[aria-label="Abrir punto de venta"]',
  },
  CONNECTION,
  {
    title: 'Ventas',
    text: 'Aquí revisas las ventas que has hecho.',
    target: 'a[href="/sales"]',
  },
  ACCOUNT,
];

const stepsFor = (role: string) => (role === 'cashier' ? CASHIER_STEPS : OWNER_STEPS);

/** El primer elemento que se ve en pantalla (el mismo enlace puede estar en el menú lateral y en el de celular). */
function visibleRect(selector?: string): DOMRect | null {
  if (!selector) return null;
  for (const element of document.querySelectorAll(selector)) {
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return rect;
  }
  return null;
}

const CARD_WIDTH = 320;
// shortcut: alto aproximado del globo (el texto más largo); medirlo si un paso nuevo es mucho más largo.
const CARD_HEIGHT = 220;
const GAP = 12;

type CardPosition = { top?: number; bottom?: number; left: number };

/** Debajo del elemento si cabe; si no, encima; si tampoco (el menú lateral), al lado; y siempre dentro de la pantalla. */
export function cardPosition(rect: DOMRect, screen: { width: number; height: number }): CardPosition {
  const centered = Math.min(
    Math.max(GAP, rect.left + rect.width / 2 - CARD_WIDTH / 2),
    screen.width - CARD_WIDTH - GAP,
  );
  const left = Math.max(GAP, centered);
  if (rect.bottom + GAP + CARD_HEIGHT <= screen.height) return { top: rect.bottom + GAP, left };
  if (rect.top - GAP - CARD_HEIGHT >= 0) return { bottom: screen.height - rect.top + GAP, left };
  const lowest = Math.max(GAP, screen.height - CARD_HEIGHT - GAP);
  if (rect.right + GAP + CARD_WIDTH <= screen.width)
    return { top: Math.min(Math.max(GAP, rect.top), lowest), left: rect.right + GAP };
  return { top: lowest, left };
}

export function WelcomeTour() {
  const { user } = useAuth();
  const [index, setIndex] = useState<number | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  // Espera a que el dueño acepte los términos: esa ventana va primero y taparía el tutorial.
  const enabled = !!user && user.role !== 'superadmin' && !termsPending(user);
  const steps = user ? stepsFor(user.role) : [];

  useEffect(() => {
    if (!enabled || !user) return;
    // Espera a que la pantalla termine de dibujarse para que los globos encuentren sus botones.
    const timer = localStorage.getItem(tourDoneKey(user.id)) ? undefined : window.setTimeout(() => setIndex(0), 600);
    const restart = () => setIndex(0);
    window.addEventListener(RESTART_TOUR_EVENT, restart);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(RESTART_TOUR_EVENT, restart);
    };
  }, [enabled, user?.id]);

  const step = index === null ? null : steps[index];

  useLayoutEffect(() => {
    if (!step) return;
    const measure = () => setRect(visibleRect(step.target));
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [step]);

  const finish = useCallback(() => {
    if (user) localStorage.setItem(tourDoneKey(user.id), '1');
    setIndex(null);
  }, [user]);

  useEffect(() => {
    if (!step) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && finish();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, finish]);

  if (!step || index === null) return null;
  const last = index === steps.length - 1;

  // Sin elemento visible, al centro.
  const position: CSSProperties = rect
    ? cardPosition(rect, { width: window.innerWidth, height: window.innerHeight })
    : { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };

  return (
    <div className="fixed inset-0 z-[70]">
      {rect ? (
        // El hueco alrededor del elemento señalado; la sombra enorme oscurece el resto.
        <div
          className="pointer-events-none fixed rounded-xl ring-2 ring-primary transition-all duration-300"
          style={{
            top: rect.top - 6,
            left: rect.left - 6,
            width: rect.width + 12,
            height: rect.height + 12,
            boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.55)',
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-slate-900/55" />
      )}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={step.title}
        className="fixed rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl"
        style={{ width: `min(${CARD_WIDTH}px, calc(100vw - ${GAP * 2}px))`, ...position }}
      >
        <p className="text-xs font-semibold text-primary">
          {index + 1} de {steps.length}
        </p>
        <h3 className="mt-1 text-lg font-semibold">{step.title}</h3>
        <p className="mt-2 text-sm text-muted-foreground">{step.text}</p>
        <div className="mt-4 flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={finish}>
            Saltar
          </Button>
          <div className="ml-auto flex gap-2">
            {index > 0 && (
              <Button variant="outline" size="sm" onClick={() => setIndex(index - 1)}>
                Atrás
              </Button>
            )}
            <Button key={index} autoFocus size="sm" onClick={() => (last ? finish() : setIndex(index + 1))}>
              {last ? 'Terminar' : 'Siguiente'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
