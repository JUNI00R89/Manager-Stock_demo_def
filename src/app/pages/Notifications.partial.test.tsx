import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const getProducts = vi.fn(async () => {
  throw new Error('Sin permiso para el catálogo.');
});
const getSales = vi.fn(async () => {
  throw new Error('Sin permiso para las ventas.');
});

vi.mock('../components/Layout', () => ({ Layout: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../services/dataService', () => ({ dataService: { getProducts, getSales } }));
vi.mock('../utils/notifications', () => ({ toastError: vi.fn() }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'U1', role: 'owner' } }) }));
vi.mock('../context/BusinessContext', () => ({
  useBusiness: () => ({ config: { type: 'retail', features: { inventory: true, pos: true } } }),
}));

const { Notifications } = await import('./Notifications');

describe('Notificaciones cuando una consulta falla', () => {
  it('no dice «No hay notificaciones» si no pudo revisar: avisa qué no cargó', async () => {
    render(
      <MemoryRouter>
        <Notifications />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/No se pudieron revisar todas las alertas/)).toBeInTheDocument();
    expect(screen.getByText(/existencias/)).toBeInTheDocument();
    expect(screen.queryByText('No hay notificaciones pendientes')).not.toBeInTheDocument();
  });
});
