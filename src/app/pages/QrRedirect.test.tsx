import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

const getPublicQrDestination = vi.fn();
const leaveTo = vi.fn();
vi.mock('../services/qrLinks', () => ({
  getPublicQrDestination: (code: string) => getPublicQrDestination(code),
  leaveTo: (url: string) => leaveTo(url),
}));

import { QrRedirect } from './QrRedirect';

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/qr/:code" element={<QrRedirect />} />
        <Route path="/" element={<p>Inicio</p>} />
        <Route path="/descargas" element={<p>Descargas</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => vi.clearAllMocks());

describe('QR del afiche', () => {
  it('lleva a una página de la web', async () => {
    getPublicQrDestination.mockResolvedValue('/descargas');
    renderAt('/qr/afiche');
    expect(screen.getByText(/Abriendo Manager Stock/)).toBeInTheDocument();
    expect(await screen.findByText('Descargas')).toBeInTheDocument();
    expect(getPublicQrDestination).toHaveBeenCalledWith('afiche');
  });

  it('sale a un link externo', async () => {
    getPublicQrDestination.mockResolvedValue('https://ejemplo.com/feria');
    renderAt('/qr/afiche');
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith('https://ejemplo.com/feria'));
  });

  it('si el servidor no responde, abre la página principal', async () => {
    getPublicQrDestination.mockRejectedValue(new Error('sin conexión'));
    renderAt('/qr/afiche');
    expect(await screen.findByText('Inicio')).toBeInTheDocument();
    expect(leaveTo).not.toHaveBeenCalled();
  });
});
