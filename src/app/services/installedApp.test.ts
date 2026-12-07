import { afterEach, describe, expect, it, vi } from 'vitest';
import { isInstalledApp, opensAsApp } from './installedApp';

const win = window as unknown as {
  managerStockDesktop?: { isDesktop?: boolean };
  Capacitor?: { isNativePlatform?: () => boolean };
};

describe('isInstalledApp', () => {
  afterEach(() => {
    delete win.managerStockDesktop;
    delete win.Capacitor;
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('en el navegador es la web (con landing)', () => {
    expect(isInstalledApp()).toBe(false);
  });

  it('la app de escritorio es app instalada', () => {
    win.managerStockDesktop = { isDesktop: true };
    expect(isInstalledApp()).toBe(true);
  });

  it('la app de Android (Capacitor) es app instalada', () => {
    win.Capacitor = { isNativePlatform: () => true };
    expect(isInstalledApp()).toBe(true);
  });
});

describe('opensAsApp', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('en el navegador normal muestra la landing', () => {
    expect(opensAsApp()).toBe(false);
  });

  it('la app web instalada desde el navegador (pantalla completa) abre en el login', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(display-mode: standalone)' }));
    expect(opensAsApp()).toBe(true);
    expect(isInstalledApp()).toBe(false);
  });
});
