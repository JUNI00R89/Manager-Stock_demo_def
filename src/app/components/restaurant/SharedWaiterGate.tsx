import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Delete, KeyRound, LogOut } from 'lucide-react';
import { Button } from '../ui/button';
import { useAuth } from '../../context/AuthContext';
import { useRestaurantScope } from '../../utils/restaurantScope';
import { useRestaurantStaff, type RestaurantStaff } from '../../utils/restaurantStaffStore';
import type { EmpleadoRef } from '../../utils/restaurantTypes';
import { getInitials } from '../../utils/restaurantFormat';

/** Sin tocar la pantalla este tiempo, el celular compartido vuelve a preguntar quién atiende. */
export const SHARED_WAITER_IDLE_MS = 180_000;

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function SharedWaiterGate({ children }: { children: (waiter: EmpleadoRef, lock: () => void) => ReactNode }) {
  const { user, logout } = useAuth();
  const scope = useRestaurantScope();
  const { staff, requiresPin, checkPin, toEmployee } = useRestaurantStaff(scope, user?.name || '');
  // El desbloqueo vive solo en memoria: recargar la página vuelve a pedir el PIN.
  const [waiter, setWaiter] = useState<EmpleadoRef | null>(null);
  const [pinTarget, setPinTarget] = useState<RestaurantStaff | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const lock = useCallback(() => {
    setWaiter(null);
    setPinTarget(null);
    setPin('');
    setError('');
  }, []);

  useEffect(() => {
    if (!waiter) return;
    let timer = window.setTimeout(lock, SHARED_WAITER_IDLE_MS);
    const restart = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(lock, SHARED_WAITER_IDLE_MS);
    };
    window.addEventListener('pointerdown', restart);
    window.addEventListener('keydown', restart);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', restart);
      window.removeEventListener('keydown', restart);
    };
  }, [waiter, lock]);

  if (waiter) return <>{children(waiter, lock)}</>;

  const waiters = staff.filter(person => person.role === 'mesero' && person.active);

  const choose = (person: RestaurantStaff) => {
    if (!requiresPin(person)) {
      setWaiter(toEmployee(person));
      return;
    }
    setPinTarget(person);
    setPin('');
    setError('');
  };

  const confirm = async () => {
    if (!pinTarget || checking || pin.length < 4) return;
    setChecking(true);
    try {
      if (await checkPin(pinTarget, pin)) {
        setWaiter(toEmployee(pinTarget));
        setPinTarget(null);
      } else {
        setError('PIN incorrecto. Inténtalo de nuevo.');
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo comprobar el PIN.');
    } finally {
      setPin('');
      setChecking(false);
    }
  };

  const press = (digit: string) => {
    setError('');
    setPin(current => (current.length < 8 ? current + digit : current));
  };

  const keyClass =
    'flex h-14 items-center justify-center rounded-2xl border border-border bg-card text-xl font-semibold text-foreground shadow-sm active:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <main className="flex min-h-[100dvh] flex-col bg-background px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-6">
      <div className="mx-auto w-full max-w-sm flex-1">
        {pinTarget ? (
          <section aria-label={`PIN de ${pinTarget.name}`}>
            <h1 className="text-center text-2xl font-bold text-foreground">Hola, {pinTarget.name}</h1>
            <p className="mt-1 text-center text-sm text-muted-foreground">Escribe tu PIN para tomar pedidos.</p>
            <div className="mt-5 flex h-12 items-center justify-center gap-2" aria-live="polite">
              {pin.length === 0 ? (
                <span className="text-sm text-muted-foreground">4 a 8 dígitos</span>
              ) : (
                Array.from({ length: pin.length }).map((_, index) => (
                  <span key={index} className="h-3.5 w-3.5 rounded-full bg-foreground" />
                ))
              )}
            </div>
            {error && <p className="text-center text-sm font-medium text-destructive">{error}</p>}
            <div className="mt-4 grid grid-cols-3 gap-2">
              {KEYS.map(digit => (
                <button key={digit} type="button" className={keyClass} onClick={() => press(digit)}>
                  {digit}
                </button>
              ))}
              <button
                type="button"
                className={keyClass}
                aria-label="Borrar"
                onClick={() => setPin(current => current.slice(0, -1))}
              >
                <Delete size={22} />
              </button>
              <button type="button" className={keyClass} onClick={() => press('0')}>
                0
              </button>
              <Button
                type="button"
                className="h-14 rounded-2xl text-base"
                onClick={() => void confirm()}
                disabled={pin.length < 4 || checking}
              >
                Entrar
              </Button>
            </div>
            <Button variant="ghost" className="mt-3 h-11 w-full" onClick={lock}>
              Volver
            </Button>
          </section>
        ) : (
          <section>
            <h1 className="text-2xl font-bold text-foreground">¿Quién toma el pedido?</h1>
            <p className="mt-1 text-sm text-muted-foreground">Toca tu nombre para empezar.</p>
            <div className="mt-5 space-y-2">
              {waiters.length === 0 && (
                <p className="rounded-2xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
                  No hay meseros activos. Pide al administrador que los agregue en Ajustes del restaurante.
                </p>
              )}
              {waiters.map(person => (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => choose(person)}
                  className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2 text-left shadow-sm active:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/12 text-sm font-bold text-primary">
                    {getInitials(person.name)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-base font-semibold text-foreground">{person.name}</span>
                  {requiresPin(person) && (
                    <KeyRound size={16} className="text-muted-foreground" aria-label="Pide PIN" />
                  )}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
      <Button variant="ghost" className="mx-auto mt-6 h-11" onClick={logout}>
        <LogOut size={16} /> Cerrar sesión del celular
      </Button>
    </main>
  );
}
