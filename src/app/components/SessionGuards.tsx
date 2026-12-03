import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/dataService';
import { isDesktopMode } from '../services/desktop';
import { TERMS_VERSION } from '../utils/legal';
import { toastError } from '../utils/notifications';
import { SESSION_EXPIRY_EVENT, sessionExpiry } from '../utils/sessionExpiry';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';

/** Minutos antes del cierre por inactividad en que se avisa. */
export const WARNING_MINUTES = 5;
const WARNING_TOAST_ID = 'session-expiry-warning';

/**
 * Cuentas sin la versión vigente de los términos (creadas antes, o desde una app anterior):
 * el propietario los acepta una vez antes de seguir. Los empleados no: el titular de la cuenta es el dueño.
 */
export const termsPending = (user: { role: string; termsVersion?: string | null } | null) =>
  !isDesktopMode() && user?.role === 'owner' && user.termsVersion !== TERMS_VERSION;

function TermsGate() {
  const { user, acceptTerms, logout } = useAuth();
  const [saving, setSaving] = useState(false);
  if (!termsPending(user)) return null;

  const accept = async () => {
    setSaving(true);
    try {
      await acceptTerms(TERMS_VERSION);
      toast.success('Gracias. Quedó registrada tu aceptación.');
    } catch (error) {
      toastError(error, 'No se pudo registrar la aceptación.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={() => undefined}>
      <DialogContent
        className="[&>button.absolute]:hidden"
        onEscapeKeyDown={e => e.preventDefault()}
        onInteractOutside={e => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Términos y tratamiento de datos</DialogTitle>
          <DialogDescription>
            Para seguir usando Manager Stock necesitamos que aceptes los{' '}
            <a href="/terminos" target="_blank" rel="noreferrer" className="font-semibold text-orange-600 underline">
              Términos y condiciones
            </a>{' '}
            y autorices el tratamiento de tus datos según la{' '}
            <a href="/privacidad" target="_blank" rel="noreferrer" className="font-semibold text-orange-600 underline">
              Política de tratamiento de datos
            </a>{' '}
            (Ley 1581 de 2012).
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={logout} disabled={saving}>
            Cerrar sesión
          </Button>
          <Button onClick={accept} disabled={saving} className="bg-orange-600 text-white hover:bg-orange-700">
            Acepto
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Avisa unos minutos antes de que la sesión se cierre por inactividad; cualquier uso la renueva. */
function SessionExpiryNotice() {
  const { user, logout } = useAuth();
  const [expiresAt, setExpiresAt] = useState<number | null>(sessionExpiry());
  const logoutRef = useRef(logout);
  logoutRef.current = logout;
  const userId = user?.id;

  useEffect(() => {
    const onExpiry = (event: Event) => setExpiresAt((event as CustomEvent<number>).detail);
    window.addEventListener(SESSION_EXPIRY_EVENT, onExpiry);
    return () => window.removeEventListener(SESSION_EXPIRY_EVENT, onExpiry);
  }, []);

  useEffect(() => {
    toast.dismiss(WARNING_TOAST_ID);
    if (!userId || !expiresAt || isDesktopMode()) return;
    const warnIn = expiresAt - WARNING_MINUTES * 60_000 - Date.now();
    const closeIn = expiresAt - Date.now();
    const warn = window.setTimeout(
      () =>
        toast.warning('Tu sesión se cerrará pronto por inactividad', {
          id: WARNING_TOAST_ID,
          description: `En ${WARNING_MINUTES} minutos tendrás que volver a iniciar sesión.`,
          duration: Infinity,
          action: {
            label: 'Seguir conectado',
            onClick: () => {
              // Cualquier petición renueva la sesión y trae el nuevo vencimiento.
              authService.me().catch(() => undefined);
            },
          },
        }),
      Math.max(0, warnIn),
    );
    const close = window.setTimeout(
      () => {
        toast.dismiss(WARNING_TOAST_ID);
        toast.info('La sesión se cerró por inactividad. Inicia sesión de nuevo.');
        logoutRef.current();
      },
      Math.max(0, closeIn),
    );
    return () => {
      window.clearTimeout(warn);
      window.clearTimeout(close);
    };
  }, [userId, expiresAt]);

  return null;
}

export function SessionGuards() {
  return (
    <>
      <TermsGate />
      <SessionExpiryNotice />
    </>
  );
}
