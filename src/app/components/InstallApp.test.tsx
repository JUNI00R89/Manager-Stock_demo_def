import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toastSuccess = vi.fn();
vi.mock('sonner', () => ({ toast: { success: (...args: unknown[]) => toastSuccess(...args), error: vi.fn() } }));

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0';

let standalone = false;
function promptEvent(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: ReturnType<typeof vi.fn>;
    userChoice: Promise<{ outcome: string }>;
  };
  event.prompt = vi.fn(async () => undefined);
  event.userChoice = Promise.resolve({ outcome });
  return event;
}

async function load(userAgent: string) {
  vi.resetModules();
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  const service = await import('../services/installApp');
  service.startInstallListener();
  const ui = await import('./InstallApp');
  return { ...service, ...ui };
}

beforeEach(() => {
  standalone = false;
  toastSuccess.mockReset();
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({ matches: query.includes('standalone') && standalone, media: query })),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('botón Instalar app', () => {
  it('no aparece si el navegador no ofrece instalar y no es iPhone', async () => {
    const { InstallAppButton } = await load(FIREFOX);
    const { container } = render(<InstallAppButton />);
    expect(container).toBeEmptyDOMElement();
  });

  it('aparece cuando el navegador ofrece instalar y abre su aviso', async () => {
    const { InstallAppButton } = await load(FIREFOX);
    render(<InstallAppButton />);
    const event = promptEvent('accepted');
    act(() => {
      window.dispatchEvent(event);
    });
    fireEvent.click(screen.getByRole('button', { name: /Instalar/ }));
    await act(async () => {});
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(toastSuccess).toHaveBeenCalled();
  });

  it('desaparece al quedar instalada', async () => {
    const { InstallAppButton } = await load(FIREFOX);
    render(<InstallAppButton />);
    act(() => {
      window.dispatchEvent(promptEvent('accepted'));
    });
    expect(screen.getByRole('button', { name: /Instalar/ })).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });
    expect(screen.queryByRole('button', { name: /Instalar/ })).not.toBeInTheDocument();
  });

  it('en iPhone explica Compartir → Agregar a inicio', async () => {
    const { InstallAppButton } = await load(IPHONE);
    render(<InstallAppButton />);
    fireEvent.click(screen.getByRole('button', { name: /Instalar/ }));
    expect(await screen.findByRole('dialog')).toHaveTextContent(/Agregar a inicio/);
  });
});

describe('tarjeta de Mi cuenta', () => {
  it('ya instalada: lo dice y no ofrece instalar', async () => {
    standalone = true;
    const { InstallAppCard } = await load(FIREFOX);
    render(<InstallAppCard />);
    expect(screen.getByText(/ya está instalada/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Instalar/ })).not.toBeInTheDocument();
  });

  it('sin aviso del navegador: muestra los pasos de su navegador', async () => {
    const { InstallAppCard } = await load(FIREFOX);
    render(<InstallAppCard />);
    expect(screen.getByText(/Chrome o Edge/)).toBeInTheDocument();
  });

  it('con aviso del navegador: botón para instalar en un clic', async () => {
    const { InstallAppCard } = await load(FIREFOX);
    render(<InstallAppCard />);
    const event = promptEvent('dismissed');
    act(() => {
      window.dispatchEvent(event);
    });
    fireEvent.click(screen.getByRole('button', { name: /Instalar/ }));
    await act(async () => {});
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(toastSuccess).not.toHaveBeenCalled();
  });
});
