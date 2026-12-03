import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getBusinessConfig } from '../services/dataService';
import { BusinessProvider, DEFAULT_CONFIGS, useBusiness } from './BusinessContext';
import { ThemeProvider } from './ThemeContext';

const cashier = { user: { id: 'U1', role: 'cashier' }, loading: false };
let auth: { user: typeof cashier.user | null; loading: boolean } = cashier;
vi.mock('./AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../services/dataService', () => ({ getBusinessConfig: vi.fn(), saveBusinessConfig: vi.fn() }));

function Status() {
  const { config, isConfigured } = useBusiness();
  return <p>{isConfigured ? `configurado: ${config?.name}` : 'sin configurar'}</p>;
}

const renderProvider = () =>
  render(
    <ThemeProvider>
      <BusinessProvider>
        <Status />
      </BusinessProvider>
    </ThemeProvider>,
  );

describe('configuración del negocio sin internet', () => {
  beforeEach(() => {
    auth = cashier;
    localStorage.clear();
    localStorage.setItem('businessConfig', JSON.stringify({ ...DEFAULT_CONFIGS.restaurant, name: 'Sabores' }));
  });

  it('sin red usa la copia guardada en el equipo en vez de mandar a configurar el negocio', async () => {
    vi.mocked(getBusinessConfig).mockRejectedValue(new TypeError('Failed to fetch'));
    renderProvider();
    expect(await screen.findByText('configurado: Sabores')).toBeInTheDocument();
  });

  it('no borra la copia mientras la sesión todavía está cargando al abrir la app', async () => {
    vi.mocked(getBusinessConfig).mockRejectedValue(new TypeError('Failed to fetch'));
    auth = { user: null, loading: true };
    const view = renderProvider();
    auth = cashier;
    view.rerender(
      <ThemeProvider>
        <BusinessProvider>
          <Status />
        </BusinessProvider>
      </ThemeProvider>,
    );
    expect(await screen.findByText('configurado: Sabores')).toBeInTheDocument();
  });

  it('si el servidor responde con error no confía en la copia guardada', async () => {
    vi.mocked(getBusinessConfig).mockRejectedValue(Object.assign(new Error('Prohibido'), { status: 403 }));
    renderProvider();
    expect(await screen.findByText('sin configurar')).toBeInTheDocument();
  });
});
