import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/dataService', () => ({
  getBusinessUsers: vi.fn(async () => []),
  getCustomRoles: vi.fn(async () => [
    { id: 'r1', name: 'Mesero', permissions: ['orders.manage', 'orders.view'], createdAt: '', preset: 'waiter' },
    { id: 'r2', name: 'Inventarista', permissions: ['inventory.view'], createdAt: '', preset: null },
  ]),
  createBusinessUser: vi.fn(async () => ({})),
  updateBusinessUser: vi.fn(),
  createCustomRole: vi.fn(),
  updateCustomRole: vi.fn(),
  deleteCustomRole: vi.fn(),
  resetBusinessUserPassword: vi.fn(),
}));
vi.mock('../components/Layout', () => ({ Layout: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-owner', role: 'owner', name: 'Dueña' } }),
}));
let businessType = 'restaurant';
vi.mock('../context/BusinessContext', () => ({ useBusiness: () => ({ config: { type: businessType } }) }));

import { createBusinessUser } from '../services/dataService';
import { UsersRoles } from './UsersRoles';

beforeAll(() => {
  // Radix Select usa APIs del navegador que jsdom no trae.
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
});
beforeEach(() => {
  businessType = 'restaurant';
  vi.mocked(createBusinessUser).mockClear();
});

function pick(trigger: HTMLElement, option: string) {
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: 'mouse' });
  fireEvent.click(screen.getByRole('option', { name: option }));
}

async function openForm() {
  render(
    <MemoryRouter>
      <UsersRoles />
    </MemoryRouter>,
  );
  await waitFor(() => expect(screen.getAllByText('Inventarista').length).toBeGreaterThan(0));
  fireEvent.click(screen.getByRole('button', { name: /Nuevo usuario/ }));
}

describe('pantalla de mesero en Usuarios y roles', () => {
  it('elegir el rol Mesero pone la pantalla de mesero y la envía al crear', async () => {
    await openForm();
    expect(screen.getByText('Pantalla')).toBeInTheDocument();
    pick(screen.getByRole('combobox', { name: 'Rol' }), 'Mesero');
    expect(within(screen.getByRole('combobox', { name: 'Pantalla' })).getByText('Mesero')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Nombre completo'), { target: { value: 'Ana Pérez' } });
    fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'ana@demo.co' } });
    fireEvent.change(screen.getByLabelText('Contraseña inicial'), { target: { value: 'Clave-segura-1' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear usuario/ }));
    await waitFor(() => expect(createBusinessUser).toHaveBeenCalled());
    expect(createBusinessUser).toHaveBeenCalledWith(expect.objectContaining({ customRoleId: 'r1', screen: 'waiter' }));
  });

  it('el rol Mesero no se puede eliminar', async () => {
    await openForm();
    const deleteButtons = screen.getAllByRole('button', { name: 'Eliminar' });
    expect(deleteButtons).toHaveLength(1); // solo Inventarista
  });

  it('en una tienda no aparece la pantalla', async () => {
    businessType = 'retail';
    await openForm();
    expect(screen.queryByText('Pantalla')).not.toBeInTheDocument();
  });
});
