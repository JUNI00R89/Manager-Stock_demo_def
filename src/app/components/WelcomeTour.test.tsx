import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TERMS_VERSION } from '../utils/legal';
import { RESTART_TOUR_EVENT, WelcomeTour, tourDoneKey } from './WelcomeTour';

type User = { id: string; role: string; termsVersion?: string };
const owner: User = { id: 'U1', role: 'owner', termsVersion: TERMS_VERSION };
let auth: { user: User | null } = { user: owner };
vi.mock('../context/AuthContext', () => ({ useAuth: () => auth }));

describe('tutorial al entrar', () => {
  beforeEach(() => {
    localStorage.clear();
    auth = { user: owner };
  });

  it('al dueño le muestra cómo montar el negocio, paso a paso', async () => {
    render(<WelcomeTour />);
    expect(await screen.findByRole('dialog', { name: /Bienvenido/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(screen.getByRole('dialog', { name: 'Productos' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Atrás' }));
    expect(screen.getByRole('dialog', { name: 'Menú' })).toBeInTheDocument();
  });

  it('al dueño y al cajero les explica el punto de conexión y que sin internet se puede seguir vendiendo', async () => {
    for (const role of ['owner', 'cashier']) {
      localStorage.clear();
      auth = { user: { ...owner, id: role, role } };
      const view = render(<WelcomeTour />);
      await screen.findByRole('dialog', { name: /Bienvenido/ });
      while (screen.queryByRole('dialog', { name: 'Conexión' }) === null) {
        fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
      }
      const text = screen.getByRole('dialog', { name: 'Conexión' }).textContent || '';
      expect(text).toMatch(/verde/i);
      expect(text).toMatch(/rojo/i);
      expect(text).toMatch(/seguir vendiendo/i);
      view.unmount();
    }
  });

  it('al cajero solo le enseña a vender, sin pasos de administración', async () => {
    auth = { user: { id: 'U2', role: 'cashier' } };
    render(<WelcomeTour />);
    await screen.findByRole('dialog', { name: /Bienvenido/ });
    const titles: string[] = [];
    for (;;) {
      titles.push(screen.getByRole('dialog').getAttribute('aria-label') || '');
      const next = screen.queryByRole('button', { name: 'Siguiente' });
      if (!next) break;
      fireEvent.click(next);
    }
    expect(titles).toContain('Punto de venta');
    expect(titles).not.toContain('Productos');
    expect(titles).not.toContain('Equipo');
  });

  it('se muestra una sola vez por usuario: saltarlo o terminarlo no lo repite', async () => {
    const view = render(<WelcomeTour />);
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Saltar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(localStorage.getItem(tourDoneKey('U1'))).toBe('1');
    view.unmount();
    render(<WelcomeTour />);
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('se puede volver a ver desde Mi cuenta', async () => {
    localStorage.setItem(tourDoneKey('U1'), '1');
    render(<WelcomeTour />);
    act(() => {
      window.dispatchEvent(new Event(RESTART_TOUR_EVENT));
    });
    expect(await screen.findByRole('dialog', { name: /Bienvenido/ })).toBeInTheDocument();
  });

  it('espera a que el dueño acepte los términos para no quedar detrás de esa ventana', async () => {
    auth = { user: { ...owner, termsVersion: 'vieja' } };
    const view = render(<WelcomeTour />);
    await new Promise(resolve => setTimeout(resolve, 800));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    auth = { user: owner };
    view.rerender(<WelcomeTour />);
    expect(await screen.findByRole('dialog', { name: /Bienvenido/ })).toBeInTheDocument();
  });

  it('el administrador de la plataforma no lo ve', async () => {
    auth = { user: { id: 'S1', role: 'superadmin' } };
    render(<WelcomeTour />);
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
