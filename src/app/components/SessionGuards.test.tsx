import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../services/dataService';
import { TERMS_VERSION } from '../utils/legal';
import { noteSessionExpiry, clearSessionExpiry } from '../utils/sessionExpiry';

const auth = { user: null as AuthUser | null, acceptTerms: vi.fn(), logout: vi.fn() };
vi.mock('../context/AuthContext', () => ({ useAuth: () => auth }));
const toastMock = vi.hoisted(() => ({ warning: vi.fn(), info: vi.fn(), success: vi.fn(), dismiss: vi.fn() }));
vi.mock('sonner', () => ({ toast: toastMock }));

import { SessionGuards, WARNING_MINUTES } from './SessionGuards';

const owner = (extra: Partial<AuthUser> = {}) =>
  ({ id: 'U1', email: 'd@t.co', name: 'Dueña', role: 'owner', businessId: 'B1', ...extra }) as AuthUser;

describe('SessionGuards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearSessionExpiry();
  });
  afterEach(() => vi.useRealTimers());

  it('pide aceptar los términos al propietario que no tiene la versión vigente', () => {
    auth.user = owner({ termsVersion: null });
    render(<SessionGuards />);
    expect(screen.getByText('Términos y tratamiento de datos')).toBeInTheDocument();
    act(() => screen.getByRole('button', { name: 'Acepto' }).click());
    expect(auth.acceptTerms).toHaveBeenCalledWith(TERMS_VERSION);
  });

  it('no molesta a quien ya aceptó ni a los empleados', () => {
    auth.user = owner({ termsVersion: TERMS_VERSION });
    const { rerender } = render(<SessionGuards />);
    expect(screen.queryByText('Términos y tratamiento de datos')).not.toBeInTheDocument();
    auth.user = owner({ role: 'cashier', termsVersion: null });
    rerender(<SessionGuards />);
    expect(screen.queryByText('Términos y tratamiento de datos')).not.toBeInTheDocument();
  });

  it('avisa antes de que venza la sesión y la cierra al vencer', () => {
    vi.useFakeTimers();
    auth.user = owner({ termsVersion: TERMS_VERSION });
    render(<SessionGuards />);
    act(() => noteSessionExpiry(new Date(Date.now() + 20 * 60_000).toISOString()));

    act(() => vi.advanceTimersByTime((20 - WARNING_MINUTES) * 60_000 - 1000));
    expect(toastMock.warning).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(2000));
    expect(toastMock.warning).toHaveBeenCalledWith(
      'Tu sesión se cerrará pronto por inactividad',
      expect.objectContaining({ action: expect.objectContaining({ label: 'Seguir conectado' }) }),
    );

    act(() => vi.advanceTimersByTime(WARNING_MINUTES * 60_000));
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });
});
