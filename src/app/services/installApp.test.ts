import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type InstallModule = typeof import('./installApp');

const UA = {
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
  ipadDesktopMode:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
  firefoxDesktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0',
  firefoxAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:128.0) Gecko/128.0 Firefox/128.0',
  samsung:
    'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
  chromeAndroid:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  edgeDesktop:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0',
  chromeDesktop:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
};

function fakePromptEvent(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: ReturnType<typeof vi.fn>;
    userChoice: Promise<{ outcome: string }>;
  };
  event.prompt = vi.fn(async () => undefined);
  event.userChoice = Promise.resolve({ outcome });
  return event;
}

let standalone = false;

async function load(): Promise<InstallModule> {
  vi.resetModules();
  const mod = await import('./installApp');
  mod.startInstallListener();
  return mod;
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
  delete (window as unknown as { Capacitor?: unknown }).Capacitor;
});

describe('modo de instalación', () => {
  it('sin aviso del navegador pide instrucciones manuales', async () => {
    const { getInstallMode } = await load();
    expect(getInstallMode()).toBe('manual');
  });

  it('cuando el navegador ofrece instalar, guarda el aviso y evita su barra automática', async () => {
    const { getInstallMode } = await load();
    const event = fakePromptEvent('accepted');
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(getInstallMode()).toBe('prompt');
  });

  it('promptInstall muestra el aviso una sola vez y devuelve la respuesta', async () => {
    const { getInstallMode, promptInstall } = await load();
    const event = fakePromptEvent('dismissed');
    window.dispatchEvent(event);
    await expect(promptInstall()).resolves.toBe('dismissed');
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(getInstallMode()).toBe('manual');
    await expect(promptInstall()).resolves.toBe('unavailable');
  });

  it('al terminar la instalación queda como instalada', async () => {
    const { getInstallMode } = await load();
    window.dispatchEvent(fakePromptEvent('accepted'));
    window.dispatchEvent(new Event('appinstalled'));
    expect(getInstallMode()).toBe('installed');
  });

  it('abierta como app instalada (ventana propia) no ofrece instalar', async () => {
    standalone = true;
    const { getInstallMode } = await load();
    window.dispatchEvent(fakePromptEvent('accepted'));
    expect(getInstallMode()).toBe('installed');
  });

  it('dentro de la app de Android o escritorio no ofrece instalar', async () => {
    (window as unknown as { Capacitor: unknown }).Capacitor = { isNativePlatform: () => true };
    const { getInstallMode } = await load();
    expect(getInstallMode()).toBe('installed');
  });

  it('avisa a quien escucha cuando cambia', async () => {
    const { subscribeInstall } = await load();
    const listener = vi.fn();
    const stop = subscribeInstall(listener);
    window.dispatchEvent(fakePromptEvent('accepted'));
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    window.dispatchEvent(new Event('appinstalled'));
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('instrucciones según el navegador', () => {
  it('iPhone: Compartir y Agregar a inicio', async () => {
    const { installHelp } = await load();
    const help = installHelp({ userAgent: UA.iphone, maxTouchPoints: 5 });
    expect(help.ios).toBe(true);
    expect(help.steps).toMatch(/Compartir/);
    expect(help.steps).toMatch(/Agregar a inicio/);
  });

  it('iPad en modo escritorio también es iOS', async () => {
    const { installHelp } = await load();
    expect(installHelp({ userAgent: UA.ipadDesktopMode, maxTouchPoints: 5 }).ios).toBe(true);
  });

  it('Safari en Mac: Agregar al Dock', async () => {
    const { installHelp } = await load();
    const help = installHelp({ userAgent: UA.macSafari, maxTouchPoints: 0 });
    expect(help.ios).toBe(false);
    expect(help.steps).toMatch(/Agregar al Dock/);
  });

  it('Firefox de computador no instala: sugiere Chrome o Edge', async () => {
    const { installHelp } = await load();
    expect(installHelp({ userAgent: UA.firefoxDesktop, maxTouchPoints: 0 }).steps).toMatch(/Chrome o Edge/);
  });

  it('Firefox de Android: menú e Instalar', async () => {
    const { installHelp } = await load();
    expect(installHelp({ userAgent: UA.firefoxAndroid, maxTouchPoints: 5 }).steps).toMatch(/Instalar/);
  });

  it('Samsung Internet: Agregar página a', async () => {
    const { installHelp } = await load();
    expect(installHelp({ userAgent: UA.samsung, maxTouchPoints: 5 }).steps).toMatch(/Agregar página a/);
  });

  it('Chrome de Android: menú e Instalar aplicación', async () => {
    const { installHelp } = await load();
    expect(installHelp({ userAgent: UA.chromeAndroid, maxTouchPoints: 5 }).steps).toMatch(/Instalar aplicación/);
  });

  it('Edge de computador: Aplicaciones', async () => {
    const { installHelp } = await load();
    expect(installHelp({ userAgent: UA.edgeDesktop, maxTouchPoints: 0 }).steps).toMatch(/Aplicaciones/);
  });

  it('Chrome de computador: ícono de instalar en la barra de direcciones', async () => {
    const { installHelp } = await load();
    expect(installHelp({ userAgent: UA.chromeDesktop, maxTouchPoints: 0 }).steps).toMatch(/barra de direcciones/);
  });
});
