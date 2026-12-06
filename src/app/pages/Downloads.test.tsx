import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
let standalone = false;

async function renderPage(userAgent: string) {
  vi.resetModules();
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  const service = await import('../services/installApp');
  service.startInstallListener();
  const { Downloads } = await import('./Downloads');
  render(
    <MemoryRouter>
      <Downloads />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  standalone = false;
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({ matches: query.includes('standalone') && standalone, media: query })),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Descargas: app web', () => {
  it('la app web aparece disponible ya', async () => {
    await renderPage(FIREFOX);
    const card = screen.getByRole('region', { name: /App web/ });
    expect(card).toHaveTextContent(/Disponible/);
  });

  it('con aviso del navegador, el botón instala en un clic', async () => {
    await renderPage(FIREFOX);
    const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
      prompt: ReturnType<typeof vi.fn>;
      userChoice: Promise<{ outcome: string }>;
    };
    event.prompt = vi.fn(async () => undefined);
    event.userChoice = Promise.resolve({ outcome: 'accepted' });
    act(() => {
      window.dispatchEvent(event);
    });
    fireEvent.click(screen.getByRole('button', { name: /Instalar la app web/ }));
    await act(async () => {});
    expect(event.prompt).toHaveBeenCalledTimes(1);
  });

  it('sin aviso, explica los pasos de este navegador', async () => {
    await renderPage(FIREFOX);
    expect(screen.getByRole('region', { name: /App web/ })).toHaveTextContent(/Chrome o Edge/);
  });

  it('en iPhone explica Compartir → Agregar a inicio', async () => {
    await renderPage(IPHONE);
    expect(screen.getByRole('region', { name: /App web/ })).toHaveTextContent(/Agregar a inicio/);
  });

  it('si ya corre instalada, lo dice', async () => {
    standalone = true;
    await renderPage(FIREFOX);
    expect(screen.getByRole('region', { name: /App web/ })).toHaveTextContent(/ya está instalada/i);
  });
});

describe('Descargas: instaladores', () => {
  it('Manager Stock para Android y el lector se descargan desde la última versión publicada', async () => {
    await renderPage(FIREFOX);
    const android = screen.getByRole('link', { name: /Descargar Manager Stock para Android/ });
    expect(android).toHaveAttribute(
      'href',
      expect.stringMatching(/releases\/latest\/download\/Manager-Stock-Android\.apk$/),
    );
    const lector = screen.getByRole('link', { name: /Descargar el lector de códigos/ });
    expect(lector).toHaveAttribute(
      'href',
      expect.stringMatching(/releases\/latest\/download\/Lector-Manager-Stock\.apk$/),
    );
  });

  it('Windows queda como «Próximamente», sin archivo', async () => {
    await renderPage(FIREFOX);
    const windows = screen.getByRole('article', { name: 'Windows' });
    expect(windows).toHaveTextContent(/Próximamente/);
    expect(windows.querySelector('a')).toBeNull();
  });
});
