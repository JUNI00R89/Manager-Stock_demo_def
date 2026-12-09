import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const checkPin = vi.fn();
const ana = { id: 'stf-ana', name: 'Ana', role: 'mesero' as const, active: true, hasPin: true };
const luis = { id: 'stf-luis', name: 'Luis', role: 'mesero' as const, active: true, hasPin: false };

vi.mock('../../utils/restaurantStaffStore', () => ({
  useRestaurantStaff: () => ({
    staff: [ana, luis, { id: 'stf-coc', name: 'Rosa', role: 'cocina', active: true, hasPin: false }],
    requiresPin: (person: { hasPin?: boolean }) => person.hasPin === true,
    checkPin,
    toEmployee: (person: { id: string; name: string; role: string }) => ({
      id: person.id,
      nombre: person.name,
      rol: person.role,
    }),
  }),
}));
vi.mock('../../utils/restaurantScope', () => ({ useRestaurantScope: () => 'negocio-1' }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { name: 'Celular salón' } }) }));

import { SHARED_WAITER_IDLE_MS, SharedWaiterGate } from './SharedWaiterGate';

function renderGate() {
  return render(
    <SharedWaiterGate>
      {(waiter, lock) => (
        <div>
          <p>Atiende {waiter.nombre}</p>
          <button type="button" onClick={lock}>
            Cambiar
          </button>
        </div>
      )}
    </SharedWaiterGate>,
  );
}

beforeEach(() => checkPin.mockReset());
afterEach(() => vi.useRealTimers());

describe('celular compartido por varios meseros', () => {
  it('pregunta quién toma el pedido y deja entrar sin PIN a quien no tiene', () => {
    renderGate();
    expect(screen.getByText('¿Quién toma el pedido?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ana/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Rosa/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Luis/ }));
    expect(screen.getByText('Atiende Luis')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar' }));
    expect(screen.getByText('¿Quién toma el pedido?')).toBeInTheDocument();
  });

  it('pide el PIN con el teclado y no deja entrar si es incorrecto', async () => {
    checkPin.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderGate();
    fireEvent.click(screen.getByRole('button', { name: /Ana/ }));
    for (const digit of ['1', '2', '3', '4']) fireEvent.click(screen.getByRole('button', { name: digit }));
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(screen.getByText(/PIN incorrecto/)).toBeInTheDocument());
    expect(checkPin).toHaveBeenCalledWith(expect.objectContaining({ id: 'stf-ana' }), '1234');
    expect(screen.queryByText('Atiende Ana')).not.toBeInTheDocument();

    for (const digit of ['4', '3', '2', '1']) fireEvent.click(screen.getByRole('button', { name: digit }));
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(screen.getByText('Atiende Ana')).toBeInTheDocument());
    expect(checkPin).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'stf-ana' }), '4321');
  });

  it('se bloquea tras 3 minutos sin tocar la pantalla', () => {
    vi.useFakeTimers();
    renderGate();
    fireEvent.click(screen.getByRole('button', { name: /Luis/ }));
    expect(SHARED_WAITER_IDLE_MS).toBe(180_000);

    act(() => vi.advanceTimersByTime(170_000));
    fireEvent.pointerDown(window);
    act(() => vi.advanceTimersByTime(170_000));
    expect(screen.getByText('Atiende Luis')).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.getByText('¿Quién toma el pedido?')).toBeInTheDocument();
  });
});
