import { useSyncExternalStore } from 'react';
import { isInstalledApp } from './installedApp';

/**
 * Instalar la web como aplicación (PWA).
 * - Chrome, Edge y Samsung avisan con `beforeinstallprompt`: lo guardamos y lo mostramos con nuestro botón.
 * - iPhone/iPad y otros navegadores no avisan: se explican los pasos de su menú.
 */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

/** installed: ya corre como app (no ofrecer). prompt: un clic instala. manual: hay que seguir pasos. */
export type InstallMode = 'installed' | 'prompt' | 'manual';

let deferredPrompt: InstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());

/** Se llama una vez al arrancar (main.tsx), antes de que el navegador dispare el aviso. */
export function startInstallListener() {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault(); // Sin la barra automática del navegador: la instalación la ofrece nuestro botón.
    deferredPrompt = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installedNow = true;
    notify();
  });
}

function runsAsApp() {
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    installedNow ||
    isInstalledApp() ||
    nav.standalone === true ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches)
  );
}

export function getInstallMode(): InstallMode {
  if (runsAsApp()) return 'installed';
  return deferredPrompt ? 'prompt' : 'manual';
}

/** Abre el aviso del navegador. El navegador solo deja usarlo una vez por aviso. */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = deferredPrompt;
  if (!event) return 'unavailable';
  deferredPrompt = null;
  await event.prompt();
  const { outcome } = await event.userChoice;
  notify();
  return outcome;
}

export function subscribeInstall(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useInstallMode(): InstallMode {
  return useSyncExternalStore(subscribeInstall, getInstallMode, () => 'manual');
}

/** Pasos para instalar a mano según el navegador. `ios`: iPhone/iPad, donde nunca hay aviso automático. */
export function installHelp(device: { userAgent: string; maxTouchPoints: number } = navigator): {
  ios: boolean;
  steps: string;
} {
  const ua = device.userAgent;
  // iPadOS se presenta como Mac; lo delata la pantalla táctil.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && device.maxTouchPoints > 1);
  if (ios)
    return {
      ios,
      steps: 'Toca el botón Compartir (el cuadro con la flecha hacia arriba) y luego "Agregar a inicio".',
    };
  if (/SamsungBrowser/.test(ua))
    return { ios, steps: 'Abre el menú (☰), toca "Agregar página a" y elige "Pantalla de inicio".' };
  if (/Firefox/.test(ua))
    return /Android/.test(ua)
      ? { ios, steps: 'Abre el menú (⋮) y toca "Instalar" o "Agregar a la pantalla de inicio".' }
      : { ios, steps: 'Firefox de computador no instala aplicaciones web. Abre esta página en Chrome o Edge.' };
  if (/Edg\//.test(ua))
    return { ios, steps: 'Abre el menú (…) → Aplicaciones → "Instalar este sitio como aplicación".' };
  if (/Android/.test(ua))
    return {
      ios,
      steps: 'Abre el menú (⋮) de Chrome y toca "Instalar aplicación" o "Agregar a la pantalla principal".',
    };
  if (/Chrome\//.test(ua))
    return {
      ios,
      steps:
        'Haz clic en el ícono de instalar al final de la barra de direcciones, o abre el menú (⋮) y busca "Instalar Manager Stock" (en algunas versiones está dentro de "Transmitir, guardar y compartir").',
    };
  if (/Safari\//.test(ua) && /Macintosh/.test(ua))
    return { ios, steps: 'En la barra de menú elige Archivo → "Agregar al Dock".' };
  return { ios, steps: 'Abre esta página en Chrome, Edge o Safari para instalarla como aplicación.' };
}
