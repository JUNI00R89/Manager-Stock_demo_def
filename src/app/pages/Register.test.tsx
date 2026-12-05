import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const registerMock = vi.fn();
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ register: registerMock }) }));

import { Register } from './Register';
import { chosenPlan } from '../utils/chosenPlan';

const renderPage = (url = '/register') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Register />
    </MemoryRouter>,
  );

describe('Register', () => {
  beforeEach(() => registerMock.mockReset());

  it('valida mientras se escribe y no envía sin aceptar los términos', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Correo Electrónico'), 'dueno@tienda');
    await user.tab();
    expect(screen.getByText(/Escribe un correo válido/)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Contraseña'), '12345678');
    expect(screen.getByText('Débil')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Crear Cuenta' }));
    expect(registerMock).not.toHaveBeenCalled();
    expect(screen.getByText(/Debes aceptar los Términos/)).toBeInTheDocument();
    // La contraseña muestra la lista de requisitos con lo que falta.
    expect(screen.getByText('Letras y números').closest('li')).toHaveTextContent('(falta)');
    expect(screen.getByText('Al menos 8 caracteres').closest('li')).toHaveTextContent('(cumple)');
  });

  it('crea la cuenta enviando la aceptación de los términos', async () => {
    registerMock.mockResolvedValue({ id: 'U1' });
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Nombre Completo'), 'Dueña Tienda');
    await user.type(screen.getByLabelText('Correo Electrónico'), 'duena@tienda.co');
    await user.type(screen.getByLabelText('Contraseña'), 'PruebaSegura123!');
    await user.type(screen.getByLabelText('Confirmar Contraseña'), 'PruebaSegura123!');
    await user.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Crear Cuenta' }));

    expect(registerMock).toHaveBeenCalledWith('duena@tienda.co', 'PruebaSegura123!', 'Dueña Tienda', true);
  });

  it('recuerda el plan elegido en la página de inicio para pagarlo después', async () => {
    registerMock.mockResolvedValue({ id: 'U1' });
    const user = userEvent.setup();
    renderPage('/register?plan=business');

    expect(screen.getByText('Negocio')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Nombre Completo'), 'Dueña Tienda');
    await user.type(screen.getByLabelText('Correo Electrónico'), 'duena@tienda.co');
    await user.type(screen.getByLabelText('Contraseña'), 'PruebaSegura123!');
    await user.type(screen.getByLabelText('Confirmar Contraseña'), 'PruebaSegura123!');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Crear Cuenta' }));

    expect(chosenPlan()).toBe('business');
  });
});
