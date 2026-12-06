import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const changePassword = vi.fn(async () => ({ ok: true, closedSessions: 2 }));
const logoutAll = vi.fn(async () => ({ ok: true, closedSessions: 3 }));
const navigate = vi.fn();

vi.mock('react-router', async importOriginal => ({
  ...(await importOriginal<typeof import('react-router')>()),
  useNavigate: () => navigate,
}));

vi.mock('../components/Layout', () => ({ Layout: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../services/dataService', () => ({ authService: { changePassword, logoutAll } }));
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'U1', name: 'Dueña', email: 'duena@negocio.co', role: 'owner' } }),
}));

const { Account } = await import('./Account');

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe('Mi cuenta', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('cambia la contraseña con la actual y la nueva repetida', async () => {
    render(<Account />);
    fill('Contraseña actual', 'ClaveVieja123');
    fill('Contraseña nueva', 'ClaveNueva456!');
    fill('Repite la contraseña nueva', 'ClaveNueva456!');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    await waitFor(() => expect(changePassword).toHaveBeenCalledWith('ClaveVieja123', 'ClaveNueva456!'));
  });

  it('no envía si la nueva no coincide', () => {
    render(<Account />);
    fill('Contraseña actual', 'ClaveVieja123');
    fill('Contraseña nueva', 'ClaveNueva456!');
    fill('Repite la contraseña nueva', 'Distinta456!');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    expect(screen.getByText('Las contraseñas nuevas no coinciden.')).toBeInTheDocument();
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('cierra la sesión en los demás dispositivos tras confirmar', async () => {
    render(<Account />);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión en los demás dispositivos' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar las demás sesiones' }));

    await waitFor(() => expect(logoutAll).toHaveBeenCalled());
  });

  it('repetir el tutorial lleva al inicio y lo empieza desde el primer paso', () => {
    const restarted = vi.fn();
    window.addEventListener('manager-stock-restart-tour', restarted);
    render(<Account />);
    fireEvent.click(screen.getByRole('button', { name: /Ver el tutorial otra vez/ }));

    expect(navigate).toHaveBeenCalledWith('/dashboard');
    expect(restarted).toHaveBeenCalled();
    window.removeEventListener('manager-stock-restart-tour', restarted);
  });
});
