import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const getProducts = vi.fn(async () => [
  {
    id: 'P1',
    name: 'Estiba plástica',
    sku: 'E1',
    category: 'Bodega',
    price: 0,
    stock: 2,
    minStock: 10,
    description: '',
    image: '',
  },
]);
const getSales = vi.fn(async () => {
  throw new Error('Este módulo no está activo para tu negocio.');
});
const toastError = vi.fn();

vi.mock('../components/Layout', () => ({ Layout: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../services/dataService', () => ({ dataService: { getProducts, getSales } }));
vi.mock('../utils/notifications', () => ({ toastError }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'U1', role: 'owner' } }) }));
vi.mock('../context/BusinessContext', () => ({
  useBusiness: () => ({ config: { type: 'warehouse', features: { inventory: true, pos: false, warehouse: true } } }),
}));

const { Notifications } = await import('./Notifications');

describe('Notificaciones en un negocio sin punto de venta (bodega)', () => {
  it('muestra el stock bajo sin pedir ventas ni mostrar error', async () => {
    render(
      <MemoryRouter>
        <Notifications />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Estiba plástica/)).toBeInTheDocument();
    expect(getSales).not.toHaveBeenCalled();
    expect(toastError).not.toHaveBeenCalled();
  });
});
