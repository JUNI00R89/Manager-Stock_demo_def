import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const getPlatformQrLinks = vi.fn();
const updatePlatformQrLink = vi.fn();
vi.mock('../../services/qrLinks', () => ({
  getPlatformQrLinks: () => getPlatformQrLinks(),
  updatePlatformQrLink: (code: string, destination: string) => updatePlatformQrLink(code, destination),
}));

import { QrLinksPanel } from './QrLinksPanel';

afterEach(() => vi.clearAllMocks());

describe('Panel del QR del afiche', () => {
  it('muestra el destino actual y guarda uno nuevo', async () => {
    getPlatformQrLinks.mockResolvedValue([
      { code: 'afiche', destination: '/', updatedAt: '2026-12-07T00:00:00+00:00' },
    ]);
    updatePlatformQrLink.mockResolvedValue({
      code: 'afiche',
      destination: '/descargas',
      updatedAt: '2026-12-07 18:00:00',
    });
    render(<QrLinksPanel />);

    const field = await screen.findByLabelText('A dónde lleva el QR');
    expect(field).toHaveValue('/');
    expect(screen.getByText(/\/qr\/afiche/)).toBeInTheDocument();
    expect(screen.getByText(/Último cambio: .*2026/)).toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Guardar destino' });
    expect(save).toBeDisabled();

    fireEvent.change(field, { target: { value: '/descargas' } });
    fireEvent.click(save);
    await waitFor(() => expect(updatePlatformQrLink).toHaveBeenCalledWith('afiche', '/descargas'));
  });

  it('avisa antes de enviar un destino que el servidor rechazaría', async () => {
    getPlatformQrLinks.mockResolvedValue([{ code: 'afiche', destination: '/', updatedAt: null }]);
    render(<QrLinksPanel />);
    const field = await screen.findByLabelText('A dónde lleva el QR');
    fireEvent.change(field, { target: { value: 'ejemplo.com' } });
    expect(screen.getByText(/empiece por \/ o por https:\/\//)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar destino' })).toBeDisabled();
  });
});
